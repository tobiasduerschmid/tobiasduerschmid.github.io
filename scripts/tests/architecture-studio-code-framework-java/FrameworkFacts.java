// Prints facts of the running Java Studio framework as JSON, for the Node tests to compare with the engine:
//
//   java studio.FrameworkFacts pipelines C C;k=v …  per argument, the pipeline the connector class C builds, with no
//                                                 settings or with the settings after it (`k=s:text`, `n:number` or
//                                                 `b:boolean`): per slot in pipeline order, the element and its
//                                                 parameters in document names
//   java studio.FrameworkFacts roles A B          per role class, the connector classes its outputs may bind over,
//                                                 whether a call must wait, and its direct base class
//
// Compiled together with the framework, in its package `studio`.
package studio;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

public final class FrameworkFacts {
    private FrameworkFacts() {
    }

    static String json(Object value) {
        if (value == null) return "null";
        if (value instanceof String text) return '"' + text.replace("\\", "\\\\").replace("\"", "\\\"") + '"';
        if (value instanceof Number || value instanceof Boolean) return value.toString();
        if (value instanceof Map<?, ?> map) {
            return map.entrySet().stream().map(entry -> json(entry.getKey()) + ":" + json(entry.getValue()))
                .collect(Collectors.joining(",", "{", "}"));
        }
        if (value instanceof List<?> list) return list.stream().map(FrameworkFacts::json).collect(Collectors.joining(",", "[", "]"));
        throw new IllegalArgumentException(value.getClass().getName());
    }

    static Map<String, Object> element(String name, Object... parameters) {
        Map<String, Object> described = new LinkedHashMap<>();
        described.put("element", name);
        for (int index = 0; index < parameters.length; index += 2) described.put((String) parameters[index], parameters[index + 1]);
        return described;
    }

    static Map<String, Object> buffer(Buffer buffer) {
        return element("buffer", "scope", buffer.scope, "capacity", buffer.capacity, "whenFull", buffer.whenFull);
    }

    static List<Map<String, Object>> pipeline(Connector connector) {
        List<Map<String, Object>> slots = new ArrayList<>();
        if (connector.join != null) slots.add(element("join", "timeoutMs", connector.join.timeoutMs));
        if (connector.shared != null) slots.add(buffer(connector.shared));
        if (connector.distribute != null) slots.add(element("distribute", "to", connector.distribute.to));
        if (connector.receiver != null) slots.add(buffer(connector.receiver));
        slots.add(element("transfer", "delayMs", connector.transfer.delayMs));
        Map<String, Object> deliver = element("deliver", "whenBusy", connector.deliver.whenBusy);
        if (connector.deliver.retryMs != null) deliver.put("retryMs", connector.deliver.retryMs);
        slots.add(deliver);
        Reply reply = connector.reply;
        if (reply != null) {
            slots.add(element("reply", "timeoutMs", reply.timeoutMs, "replyDelayMs", reply.replyDelayMs, "callerWaits", reply.callerWaits));
        }
        return slots;
    }

    static Map<String, Object> roleClasses(String[] classNames) throws Exception {
        Map<String, Object> described = new LinkedHashMap<>();
        for (String name : classNames) {
            Class<?> found = Class.forName("studio." + name);
            Map<String, Object> facts = new LinkedHashMap<>();
            if (!java.lang.reflect.Modifier.isAbstract(found.getModifiers())) {
                var constructor = found.getDeclaredConstructor();
                SendsOnlyOver restricted = (SendsOnlyOver) constructor.newInstance();
                facts.put("over", restricted.sendsOver().stream().map(Class::getSimpleName).sorted().toList());
                facts.put("waits", restricted.waits());
            }
            facts.put("base", found.getSuperclass().getSimpleName());
            described.put(name, facts);
        }
        return described;
    }

    /** A setting value as the Node test encodes it: `s:text`, `n:number` or `b:boolean`. */
    static Object decoded(String encoded) {
        String value = encoded.substring(2);
        return switch (encoded.charAt(0)) {
            case 's' -> value;
            case 'b' -> Boolean.parseBoolean(value);
            default -> value.contains(".") ? (Object) Double.parseDouble(value) : (Object) Integer.parseInt(value);
        };
    }

    /** Per argument `Class` or `Class;setting=value;…`: the pipeline the class builds with those settings. */
    static List<Object> pipelines(String[] cases) throws Exception {
        List<Object> described = new ArrayList<>();
        for (String given : cases) {
            String[] parts = given.split(";");
            Class<?> found = Class.forName("studio." + parts[0]);
            Connector connector = found == Dispatch.class ? new Dispatch(null)
                : (Connector) found.getDeclaredConstructor().newInstance();
            for (int index = 1; index < parts.length; index += 1) {
                int split = parts[index].indexOf('=');
                connector = connector.with(parts[index].substring(0, split), decoded(parts[index].substring(split + 1)));
            }
            described.add(pipeline(connector));
        }
        return described;
    }

    public static void main(String[] arguments) throws Exception {
        String[] rest = java.util.Arrays.copyOfRange(arguments, 1, arguments.length);
        Object facts = switch (arguments[0]) {
            case "pipelines" -> pipelines(rest);
            default -> roleClasses(rest);
        };
        System.out.println(json(facts));
    }
}
