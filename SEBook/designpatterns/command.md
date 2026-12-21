---
title: Command Design Pattern
layout: sebook
---

# Problem

Some objects need to ask for work to happen, but they should not know the exact object that performs the work, which method will be called, or whether the request will be executed now, queued for later, logged, repeated, or undone {% cite Gamma1995 %}.

This often starts innocently:

```java
if (actionName.equals("light:on")) {
    light.on();
} else if (actionName.equals("light:off")) {
    light.off();
} else if (actionName.equals("stereo:on")) {
    stereo.on();
    stereo.setInput("CD");
}
```

The code works, but the caller has become a dispatcher, a receiver selector, and an action implementation all at once. As the request list grows, the dispatcher becomes harder to extend, test, queue, log, and undo.

# Context

Use Command when requests must become first-class objects (values that can be stored, passed around, and returned like any other object). The pattern is a strong fit when a system needs to parameterize objects with requests, queue or log requests, support undo, or replace a dispatcher whose request-handling branches are becoming too rigid {% cite Gamma1995 Kerievsky2004 %}.

* Buttons, menu items, keyboard shortcuts, or remote-control slots should be configured with actions at runtime.
* Requests need to be queued, scheduled, retried, logged, or sent to another process.
* The system needs undo and redo, and each operation knows how to reverse itself or restore prior state.
* Several smaller operations should be bundled into a macro command.
* A conditional dispatcher is growing because every new action adds another branch.

Do not apply it automatically. If a method contains two stable branches and no need for undo, logging, queuing, or runtime configuration, a direct method call or small conditional is easier to read.

# Research Synthesis

The Gang of Four version supplies the core role model: a `Command` object encapsulates a request, an `Invoker` stores and triggers commands, and a `Receiver` does the real work. The important consequence is decoupling: the object that asks for work no longer needs to know which receiver method performs it {% cite Gamma1995 %}.

Head First Design Patterns makes the pattern concrete with a home-automation remote control. The remote knows only "press slot 0"; command objects know whether that means `light.on()`, `light.off()`, a ceiling fan speed change, a `NoCommand` Null Object placeholder, an undo operation, or a "party mode" macro {% cite FreemanRobson2020 %}.

Refactoring to Patterns gives the best adoption rule: refactor toward Command when conditional dispatch has either outgrown its class or needs runtime flexibility. The practical path is to extract each branch into an execution method, extract those methods into command classes, give them a common signature, then replace the dispatcher with a command map {% cite Kerievsky2004 %}.

# Solution

Create a small object for each request. The invoker stores commands and calls the same method on all of them, usually `execute()`. A concrete command binds a receiver to one operation, plus any arguments or previous state needed to perform the request safely {% cite Gamma1995 %}.

## UML Role Diagram

The diagram shows one idea: the invoker depends only on the `Command` interface; concrete commands decide which receiver work is done.

<div class="uml-class-diagram-container" data-uml-type="class" data-uml-spec='@startuml
layout landscape
class Client
class Invoker {
    - command: Command
    - lastCommand: Command
    + setCommand(command: Command)
    + invoke()
    + undo()
}
interface Command {
    + execute()
    + undo()
}
class ConcreteCommand {
    - receiver: Receiver
    - previousValue: Integer
    + execute()
    + undo()
}
class MacroCommand {
    - commands: Command[]
    + execute()
    + undo()
}
class Receiver {
    + action()
    + restore(value: Integer)
}
Client ..> ConcreteCommand : creates
Client ..> Receiver : configures
Invoker o--> Command : stores
ConcreteCommand ..|> Command
MacroCommand ..|> Command
ConcreteCommand --> Receiver : calls
MacroCommand o--> Command : children
note bottom of Invoker
The invoker does not know
which receiver method runs.
end note
callout top of text "Client" : Client: creates a command and binds it to a receiver
callout top of text "Invoker" : Invoker: stores a command and later calls execute()
callout bottom of text "ConcreteCommand" : Concrete command: one receiver action plus how to undo it
callout bottom of text "Receiver" : Receiver: the object that does the actual work
callout bottom of text "MacroCommand" : Macro command: runs several commands as one
@enduml'></div>

# Example: Remote Control

The remote-control example is useful because it demonstrates the pattern's full range without inventing infrastructure. A slot can hold a light command today, a stereo command tomorrow, or a macro command later. The remote does not change {% cite FreemanRobson2020 %}.

## UML Example Diagram

<div class="uml-class-diagram-container" data-uml-type="class" data-uml-spec='@startuml
layout compact 1110x876
class RemoteControl {
    - onCommand: Command
    - offCommand: Command
    - undoCommand: Command
    + setCommands(on: Command, off: Command)
    + pressOn()
    + pressOff()
    + pressUndo()
}
interface Command {
    + execute()
    + undo()
}
class LightOnCommand {
    - previousOn: Boolean
    - light: Light
    + execute()
    + undo()
}
class LightOffCommand {
    - previousOn: Boolean
    - light: Light
    + execute()
    + undo()
}
class NoCommand {
    + execute()
    + undo()
}
class Light {
    - on: Boolean
    + isOn(): Boolean
    + setOn(value: Boolean)
    + on()
    + off()
}
RemoteControl o--> Command : slot and history
LightOnCommand ..|> Command
LightOffCommand ..|> Command
NoCommand ..|> Command
LightOnCommand --> Light : capture and restore
LightOffCommand --> Light : capture and restore
note bottom of NoCommand
Null Object: every slot has
safe behavior before setup.
end note
callout top of text "RemoteControl" : Invoker: each button calls execute() on its slot
callout bottom of text "LightOnCommand" : Concrete command: saves the old light state, then turns it on
callout bottom of text "Light" : Receiver: knows how to switch the light
@enduml'></div>

## Sequence Diagram

The sequence diagram shows a light that starts off. The command captures its previous value before switching it on, then restores that value on undo. The remote remembers only the last command and consumes that one-step history after undo.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
actor user: User
participant remote: RemoteControl
participant command: LightOnCommand
participant light: Light
user -> remote: pressOn()
activate remote
remote -> command: execute()
activate command
command -> light: isOn()
activate light
light --> command: false
deactivate light
command -> light: on()
activate light
deactivate light
deactivate command
note right of remote: undoCommand := command
deactivate remote
user -> remote: pressUndo()
activate remote
remote -> command: undo()
activate command
command -> light: setOn(previousOn)
activate light
deactivate light
deactivate command
note right of remote: undoCommand := new NoCommand()
deactivate remote
callout right of text "pressOn()" : The user triggers the invoker
callout right of text "execute()" : The remote calls execute() without knowing a light is involved
callout right of text "isOn()" : The command records the previous state so undo can restore it
callout right of text "undoCommand := command" : History: the invoker keeps the last command for undo
callout bottom of text "undo()" : Undo: the same command object reverses its own effect
@enduml'></div>

# Refactoring Path

Kerievsky's refactoring is especially useful because it prevents pattern-first design. Start with working code, then refactor only when new requirements actually make the dispatcher hard to change {% cite Kerievsky2004 %}.

1. Extract the body of each branch into a well-named execution method.
2. Extract each execution method into a concrete command class.
3. Look across those classes and choose the smallest common execution signature.
4. Introduce a `Command` interface or abstract class.
5. Put concrete commands in a map keyed by command name, button slot, route name, or message type.
6. Replace the conditional dispatcher with lookup plus `execute()`.

This refactoring does more than remove a switch statement. It changes the design from "the dispatcher knows every action" to "the dispatcher hosts independently configurable actions".

# Code Example

The same remote-control design appears below in Java, C++, Python, and TypeScript. Each command remembers whether the light was on immediately before its most recent execution. This matters when On is pressed twice: undoing the second press must leave the light on. The remote supports one undo, consumed after use; it assumes no other actor changes the light between execution and undo.

> **Teaching example:** These snippets are intentionally small. They show one reasonable mapping of the pattern roles, not a finished architecture to copy unchanged. In production, always tailor the pattern to the concrete context: lifecycle, ownership, error handling, concurrency, dependency injection, language idioms, and team conventions.

<div class="inline-language-switcher" data-language-switcher data-default-language="java">
  <div class="inline-language-tabs" role="tablist" aria-label="Command pattern code language">
    <button type="button" role="tab" data-language-option="java" aria-selected="true">Java</button>
    <button type="button" role="tab" data-language-option="cpp" aria-selected="false">C++</button>
    <button type="button" role="tab" data-language-option="python" aria-selected="false">Python</button>
    <button type="button" role="tab" data-language-option="ts" aria-selected="false">TypeScript</button>
  </div>

  <div class="inline-language-panel is-active" data-language-panel="java" role="tabpanel" markdown="1">
```java
interface Command {
    void execute();
    void undo();
}

final class Light {
    private boolean on;

    boolean isOn() { return on; }

    void setOn(boolean value) {
        on = value;
        System.out.println(on ? "Light is on" : "Light is off");
    }

    void on() { setOn(true); }
    void off() { setOn(false); }
}

final class NoCommand implements Command {
    public void execute() { }
    public void undo() { }
}

final class LightOnCommand implements Command {
    private final Light light;
    private boolean previousOn;

    LightOnCommand(Light light) {
        this.light = light;
    }

    public void execute() {
        previousOn = light.isOn();
        light.on();
    }

    public void undo() {
        light.setOn(previousOn);
    }
}

final class LightOffCommand implements Command {
    private final Light light;
    private boolean previousOn;

    LightOffCommand(Light light) {
        this.light = light;
    }

    public void execute() {
        previousOn = light.isOn();
        light.off();
    }

    public void undo() {
        light.setOn(previousOn);
    }
}

final class RemoteControl {
    private Command onCommand = new NoCommand();
    private Command offCommand = new NoCommand();
    private Command undoCommand = new NoCommand();

    void setCommands(Command onCommand, Command offCommand) {
        this.onCommand = onCommand;
        this.offCommand = offCommand;
    }

    void pressOn() {
        onCommand.execute();
        undoCommand = onCommand;
    }

    void pressOff() {
        offCommand.execute();
        undoCommand = offCommand;
    }

    void pressUndo() {
        undoCommand.undo();
        undoCommand = new NoCommand();
    }
}

public class Demo {
    public static void main(String[] args) {
        Light light = new Light();
        RemoteControl remote = new RemoteControl();

        remote.setCommands(
            new LightOnCommand(light),
            new LightOffCommand(light)
        );

        remote.pressOn();    // Light is on
        remote.pressUndo();  // Light is off
    }
}
```
  </div>

  <div class="inline-language-panel" data-language-panel="cpp" role="tabpanel" markdown="1">
```cpp
#include <iostream>
#include <memory>
#include <utility>

class Command {
public:
    virtual ~Command() = default;
    virtual void execute() = 0;
    virtual void undo() = 0;
};

class Light {
public:
    bool isOn() const { return on_; }

    void setOn(bool value) {
        on_ = value;
        std::cout << (on_ ? "Light is on\n" : "Light is off\n");
    }

    void on() { setOn(true); }
    void off() { setOn(false); }

private:
    bool on_ = false;
};

class NoCommand : public Command {
public:
    void execute() override { }
    void undo() override { }
};

class LightOnCommand : public Command {
public:
    explicit LightOnCommand(std::shared_ptr<Light> light)
        : light_(std::move(light)) { }

    void execute() override {
        previousOn_ = light_->isOn();
        light_->on();
    }

    void undo() override {
        light_->setOn(previousOn_);
    }

private:
    std::shared_ptr<Light> light_;
    bool previousOn_ = false;
};

class LightOffCommand : public Command {
public:
    explicit LightOffCommand(std::shared_ptr<Light> light)
        : light_(std::move(light)) { }

    void execute() override {
        previousOn_ = light_->isOn();
        light_->off();
    }

    void undo() override {
        light_->setOn(previousOn_);
    }

private:
    std::shared_ptr<Light> light_;
    bool previousOn_ = false;
};

class RemoteControl {
public:
    RemoteControl()
        : onCommand_(std::make_shared<NoCommand>()),
          offCommand_(std::make_shared<NoCommand>()),
          undoCommand_(std::make_shared<NoCommand>()) { }

    void setCommands(std::shared_ptr<Command> onCommand,
                     std::shared_ptr<Command> offCommand) {
        onCommand_ = std::move(onCommand);
        offCommand_ = std::move(offCommand);
    }

    void pressOn() {
        onCommand_->execute();
        undoCommand_ = onCommand_;
    }

    void pressOff() {
        offCommand_->execute();
        undoCommand_ = offCommand_;
    }

    void pressUndo() {
        undoCommand_->undo();
        undoCommand_ = std::make_shared<NoCommand>();
    }

private:
    std::shared_ptr<Command> onCommand_;
    std::shared_ptr<Command> offCommand_;
    std::shared_ptr<Command> undoCommand_;
};

int main() {
    auto light = std::make_shared<Light>();
    RemoteControl remote;

    remote.setCommands(
        std::make_shared<LightOnCommand>(light),
        std::make_shared<LightOffCommand>(light)
    );

    remote.pressOn();    // Light is on
    remote.pressUndo();  // Light is off
}
```
  </div>

  <div class="inline-language-panel" data-language-panel="python" role="tabpanel" markdown="1">
```python
from abc import ABC, abstractmethod


class Command(ABC):
    @abstractmethod
    def execute(self) -> None:
        pass

    @abstractmethod
    def undo(self) -> None:
        pass


class Light:
    def __init__(self) -> None:
        self.is_on = False

    def set_on(self, value: bool) -> None:
        self.is_on = value
        print("Light is on" if value else "Light is off")

    def on(self) -> None:
        self.set_on(True)

    def off(self) -> None:
        self.set_on(False)


class NoCommand(Command):
    def execute(self) -> None:
        pass

    def undo(self) -> None:
        pass


class LightOnCommand(Command):
    def __init__(self, light: Light) -> None:
        self.light = light
        self.previous_on = False

    def execute(self) -> None:
        self.previous_on = self.light.is_on
        self.light.on()

    def undo(self) -> None:
        self.light.set_on(self.previous_on)


class LightOffCommand(Command):
    def __init__(self, light: Light) -> None:
        self.light = light
        self.previous_on = False

    def execute(self) -> None:
        self.previous_on = self.light.is_on
        self.light.off()

    def undo(self) -> None:
        self.light.set_on(self.previous_on)


class RemoteControl:
    def __init__(self) -> None:
        self.on_command = NoCommand()
        self.off_command = NoCommand()
        self.undo_command = NoCommand()

    def set_commands(self, on_command: Command, off_command: Command) -> None:
        self.on_command = on_command
        self.off_command = off_command

    def press_on(self) -> None:
        self.on_command.execute()
        self.undo_command = self.on_command

    def press_off(self) -> None:
        self.off_command.execute()
        self.undo_command = self.off_command

    def press_undo(self) -> None:
        self.undo_command.undo()
        self.undo_command = NoCommand()


light = Light()
remote = RemoteControl()
remote.set_commands(LightOnCommand(light), LightOffCommand(light))

remote.press_on()    # Light is on
remote.press_undo()  # Light is off
```
  </div>

  <div class="inline-language-panel" data-language-panel="ts" role="tabpanel" markdown="1">
```typescript
interface Command {
  execute(): void;
  undo(): void;
}

class Light {
  private onValue = false;

  isOn(): boolean { return this.onValue; }

  setOn(value: boolean): void {
    this.onValue = value;
    console.log(value ? "Light is on" : "Light is off");
  }

  on(): void { this.setOn(true); }
  off(): void { this.setOn(false); }
}

class NoCommand implements Command {
  execute(): void {}
  undo(): void {}
}

class LightOnCommand implements Command {
  private previousOn = false;

  constructor(private readonly light: Light) {}

  execute(): void {
    this.previousOn = this.light.isOn();
    this.light.on();
  }

  undo(): void {
    this.light.setOn(this.previousOn);
  }
}

class LightOffCommand implements Command {
  private previousOn = false;

  constructor(private readonly light: Light) {}

  execute(): void {
    this.previousOn = this.light.isOn();
    this.light.off();
  }

  undo(): void {
    this.light.setOn(this.previousOn);
  }
}

class RemoteControl {
  private onCommand: Command = new NoCommand();
  private offCommand: Command = new NoCommand();
  private undoCommand: Command = new NoCommand();

  setCommands(onCommand: Command, offCommand: Command): void {
    this.onCommand = onCommand;
    this.offCommand = offCommand;
  }

  pressOn(): void {
    this.onCommand.execute();
    this.undoCommand = this.onCommand;
  }

  pressOff(): void {
    this.offCommand.execute();
    this.undoCommand = this.offCommand;
  }

  pressUndo(): void {
    this.undoCommand.undo();
    this.undoCommand = new NoCommand();
  }
}

const light = new Light();
const remote = new RemoteControl();
remote.setCommands(new LightOnCommand(light), new LightOffCommand(light));

remote.pressOn();    // Light is on
remote.pressUndo();  // Light is off
```
  </div>
</div>

In languages with first-class functions, a command can sometimes be just a function or closure. That is fine for simple "execute only" callbacks. Use an explicit command object when the request needs identity, metadata, validation, authorization, undo state, serialization, composition, or test seams.

# Design Decisions

## Execute Only vs. Execute and Undo

The smallest command interface has only `execute()`. Add `undo()` only when the product actually needs undo or redo. Undo is not automatic: each command must either store enough old state to restore the receiver or know the inverse operation. Commands that cannot be undone should say so explicitly rather than pretending. A multi-step history needs a separate record of each execution, because pushing the same mutable command object repeatedly would overwrite earlier snapshots. Redo also needs a defined policy for reapplying the saved request.

## Constructor Arguments vs. Execute Arguments

Some commands receive all data in the constructor:

```java
new PasteCommand(editor, clipboardText)
```

Others receive a request object at execution time:

```java
command.execute(requestContext)
```

Constructor arguments make commands self-contained, which helps queuing and logging. Execute arguments keep reusable command objects small, which helps dispatch tables and web handlers. Pick one common signature per command family.

## Receiver-Centric vs. Smart Commands

A simple command just forwards one call to a receiver. A smarter command can validate permissions, store previous receiver state, coordinate several receiver calls, or emit domain events. GoF also permits a command to perform the work itself when no separate receiver is needed. Keep that logic inside the command only when it belongs to the request itself. If commands start becoming mini services with unrelated responsibilities, the pattern is hiding a design problem.

## Null Command

A `NoCommand` object is the Null Object version of Command. It lets an invoker safely call `execute()` without repeated null checks. This is useful for default remote-control slots, disabled menu actions, optional hooks, or empty macro steps.

## Macro Command

A macro command stores a list of commands and implements the same interface. `execute()` runs each child command in order. `undo()` usually runs the same child commands in reverse order, because the last executed command is normally the first one that must be reversed.

## Queued and Logged Commands

For durable queues or logs that survive a process restart, commands need serializable request data and stable receiver identifiers. An in-memory queue can hold live objects as long as their lifetimes remain valid. A command like "email user 42 with template welcome" can be serialized. A command holding a raw in-memory `User` object usually cannot. This is the point where Command overlaps with messages, jobs, and event-driven architecture. Retrying execution also requires an idempotency policy (repeating a request has the same effect as running it once) or a duplicate-detection policy; merely wrapping work in a Command does not make repeating side effects safe.

# Consequences

The main benefit is decoupling. Invokers can be configured with new commands without changing their code, and receivers can evolve without forcing every button, menu item, queue worker, or dispatcher to know their full API.

The costs are real:

* More classes or functions exist in the design.
* The actual receiver method is one indirection away, so tracing execution takes more navigation.
* Undo requires careful state management; a command that only knows "do" does not magically know "undo".
* Overuse turns straightforward method calls into an abstraction maze.

The pattern earns its complexity when requests need a lifecycle: configure, execute, remember, undo, replay, queue, log, retry, compose, or inspect.

# Good Examples

| Example | Why Command fits |
|---|---|
| GUI buttons, toolbar actions, and menu items | The same button/menu framework can invoke any action object. Java Swing's `Action` is used by buttons, menus, toolbars, and action maps {% cite OracleSwingAction %}. |
| Undoable editor operations | Each edit can store enough state to undo or redo itself. Java Swing's `UndoableEdit` and `UndoManager` are a direct production example of this idea {% cite OracleUndoableEdit %}. |
| Job queues | A job object packages work so it can be delayed, retried, distributed, or logged. |
| Game input replay | Player input commands can be recorded, replayed, reversed, or sent over a network. |
| Transaction scripts and workflow steps | A workflow engine can execute a sequence of command objects without embedding each concrete operation in the engine. |
| CLI subcommands | Each subcommand can parse its own options and implement a common `run()` method. |

# Related Patterns

| Pattern | Similarity | Difference |
|---|---|---|
| [Strategy](/SEBook/designpatterns/strategy.html) | Both wrap behavior behind a common interface. | Strategy selects an algorithm; Command represents a request that can have lifecycle state such as undo, queuing, or logging. |
| [Observer](/SEBook/designpatterns/observer.html) | Both decouple senders from receivers. | Observer broadcasts a change to many listeners; Command packages one request for one invoker to execute. |
| [Mediator](/SEBook/designpatterns/mediator.html) | Both can reduce direct coupling between objects. | Mediator centralizes coordination rules; Command decentralizes actions into request objects. |
| [Composite](/SEBook/designpatterns/composite.html) | Macro commands compose commands into a tree or list. | Composite is the structural mechanism; Command is the behavioral intent. |
| Memento | Both can support undo. | Command represents the *operation* to perform (and might need to know how to reverse it); Memento captures and externalizes a *snapshot of state* without violating encapsulation. Memento is commonly combined with Command to implement undo when re-executing the inverse operation is impractical. |

# Check Yourself

{% include flashcards.html id="design_pattern_command" %}

{% include quiz.html id="design_pattern_command" %}

# Further Reading

* Erich Gamma, Richard Helm, Ralph Johnson, and John Vlissides, [Design Patterns: Elements of Reusable Object-Oriented Software](https://www.pearson.com/en-us/subject-catalog/p/Gamma-Design-Patterns-Elements-of-Reusable-Object-Oriented-Software/P200000009480?view=educator).
* Joshua Kerievsky, [Replace Conditional Dispatcher with Command](https://www.industriallogic.com/refactoring-to-patterns/catalog/conditionDispatcherWithCommand) in Refactoring to Patterns.
* Eric Freeman and Elisabeth Robson, [Head First Design Patterns, 2nd Edition](https://www.oreilly.com/library/view/head-first-design/9781492077992/preface02.html), Chapter 6.
* Oracle Java documentation: [Swing Action usage](https://docs.oracle.com/javase/8/docs/api/javax/swing/class-use/Action.html) and [UndoableEdit](https://docs.oracle.com/en/java/javase/11/docs/api/java.desktop/javax/swing/undo/UndoableEdit.html).
