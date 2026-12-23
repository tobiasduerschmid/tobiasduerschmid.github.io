---
title: Visitor Design Pattern
layout: sebook
---

# Context
Visitor is a behavioral pattern. Consider a compiler that represents programs as Abstract Syntax Trees (ASTs). The compiler needs to perform many distinct and unrelated operations across this tree, such as type-checking, code generation, and pretty-printing.

# Problem
Distributing all these diverse operations directly across the node classes of the AST would heavily clutter the structure.
*   **Unrelated Responsibilities:** Type-checking, code generation, and pretty-printing change for different reasons. Mixing all their implementations into each node can obscure both the syntax model and each complete algorithm. Keeping an operation on the nodes can still be reasonable when that behavior is central to them and the set of operations is small.
*   **Extension Cost:** A new operation can require edits across many node classes. Visitor supports the [Open/Closed Principle](/SEBook/designprinciples/solid.html#openclosed-principle-ocp) for adding operations, while accepting a different cost when new node types are introduced.

# Solution
The **Visitor Pattern** represents an operation to be performed on the elements of an object structure. It lets you define a new operation without changing the classes of the elements on which it operates.

It achieves this through a technique called **double-dispatch**. The operation that gets executed depends on *two* types: the type of the Visitor and the type of the Element it visits. First, `node.accept(visitor)` dispatches to the concrete node's implementation. That implementation calls the visitor method for its node type; dispatch on the visitor then selects the concrete algorithm.

In the C++ example, overload resolution selects `visit(AssignmentNode&)` inside `AssignmentNode::accept`, where the node type is known statically; virtual dispatch then selects the visitor implementation. Overloading alone would not select an overload from the runtime type of a `Node&`. The Java, Python, and TypeScript examples use distinct method names to make the same two-step selection explicit.

The key participants are:
1.  **Visitor:** Declares a `visit` operation for each class of `ConcreteElement` in the object structure.
2.  **ConcreteVisitor:** Implements the operations declared by the `Visitor`, providing the algorithm and accumulating state as it traverses the structure.
3.  **Element:** Defines an `accept` operation that takes a visitor as an argument.
4.  **ConcreteElement:** Implements the `accept` operation by calling back to the specific `visit` method on the visitor that corresponds to its own class.
5.  **ObjectStructure:** Can enumerate its elements; it can be a [composite](/SEBook/designpatterns/composite.html) or a collection such as a list or a set.

> [!WARNING]
> If new concrete element types are added frequently, this pattern is often a poor choice. Rearranging existing nodes in a tree does not by itself require a new visitor method. Adding a new `ConcreteElement` requires adding a corresponding operation to the `Visitor` interface and updating every single `ConcreteVisitor`.

## UML Role Diagram

<div class="uml-class-diagram-container" data-uml-type="class" data-uml-spec='@startuml
layout compact 1110x876
interface Visitor {
    + visitConcreteElementA(ConcreteElementA)
    + visitConcreteElementB(ConcreteElementB)
}
class ConcreteVisitor1 {
    + visitConcreteElementA(ConcreteElementA)
    + visitConcreteElementB(ConcreteElementB)
}
class ConcreteVisitor2 {
    + visitConcreteElementA(ConcreteElementA)
    + visitConcreteElementB(ConcreteElementB)
}
interface Element {
    + accept(Visitor)
}
class ConcreteElementA {
    + accept(Visitor)
}
class ConcreteElementB {
    + accept(Visitor)
}
class ObjectStructure

ConcreteVisitor1 ..|> Visitor
ConcreteVisitor2 ..|> Visitor
ConcreteElementA ..|> Element
ConcreteElementB ..|> Element

ObjectStructure o--> Element
Client --> Visitor
Client --> ObjectStructure
callout top of text "Visitor" : Visitor: one visit method per element class
callout bottom of text "ConcreteVisitor1" : Concrete visitor: one operation for every element type
callout top of text "Element" : Element: accept() lets a visitor in
callout bottom of text "ConcreteElementA" : accept() calls visitConcreteElementA(this): the second dispatch
callout top of text "ObjectStructure" : Object structure: holds the elements a visitor walks
@enduml'></div>

## UML Example Diagram

The two visitors represent separate compiler operations over the same node types. The code below implements only the type-checking visitor to keep the dispatch mechanism visible.

<div class="uml-class-diagram-container" data-uml-type="class" data-uml-spec='@startuml
interface NodeVisitor {
    + visitAssignment(AssignmentNode)
    + visitVariableRef(VariableRefNode)
}
class TypeCheckingVisitor {
    + visitAssignment(AssignmentNode)
    + visitVariableRef(VariableRefNode)
}
class CodeGeneratingVisitor {
    + visitAssignment(AssignmentNode)
    + visitVariableRef(VariableRefNode)
}

interface Node {
    + accept(NodeVisitor)
}
class AssignmentNode {
    + accept(NodeVisitor)
}
class VariableRefNode {
    + accept(NodeVisitor)
}

TypeCheckingVisitor ..|> NodeVisitor
CodeGeneratingVisitor ..|> NodeVisitor
AssignmentNode ..|> Node
VariableRefNode ..|> Node
callout top of text "NodeVisitor" : Visitor: one visit method per node type
callout bottom of text "TypeCheckingVisitor" : Concrete visitor: a whole compiler pass in one class
callout top of text "Node" : Element: every node accepts visitors
callout bottom of text "AssignmentNode" : accept() calls visitAssignment(this)
@enduml'></div>

## Sequence Diagram

This sequence traces double dispatch at runtime. The client calls only `accept()`, yet the method that finally runs depends on both the node and the visitor. The last call reuses the `AssignmentNode` with a `CodeGeneratingVisitor` from the example diagram, so the same node takes part in a second operation without changing.

<div class="uml-class-diagram-container" data-uml-type="sequence" data-uml-spec='@startuml
participant client: Demo
participant assignment: AssignmentNode
participant reference: VariableRefNode
participant checker: TypeCheckingVisitor
participant generator: CodeGeneratingVisitor
client -> assignment: accept(checker)
activate assignment
assignment -> checker: visitAssignment(this)
activate checker
deactivate checker
deactivate assignment
client -> reference: accept(checker)
activate reference
reference -> checker: visitVariableRef(this)
activate checker
deactivate checker
deactivate reference
client -> assignment: accept(generator)
activate assignment
assignment -> generator: visitAssignment(this)
activate generator
deactivate generator
deactivate assignment
callout right of text "accept(checker)" occurrence 1 : First dispatch: the runtime node type selects which accept() runs
callout right of text "visitAssignment(this)" occurrence 1 : Second dispatch: the node names its own type, and the visitor type selects the algorithm
callout right of text "visitVariableRef(this)" : A different node calls a different visit method, with no type checks
callout right of text "accept(generator)" : Same node, other visitor: a new operation without editing AssignmentNode
@enduml'></div>

## Code Example

This example demonstrates dispatch over two node types using a flat collection. Its visitor prints which type-checking action would run; it does not implement a type system or a complete AST traversal. Each node accepts a visitor and calls the overload or method that matches its concrete type. The Java snippet uses `List.of`, available in Java 9 and later.

> **Teaching example:** These snippets are intentionally small. They show one reasonable mapping of the pattern roles, not a finished architecture to copy unchanged. In production, always tailor the pattern to the concrete context: lifecycle, ownership, error handling, concurrency, dependency injection, language idioms, and team conventions.

<div class="inline-language-switcher" data-language-switcher data-default-language="java">
  <div class="inline-language-tabs" role="tablist" aria-label="Visitor code language">
    <button type="button" role="tab" data-language-option="java" aria-selected="true">Java</button>
    <button type="button" role="tab" data-language-option="cpp" aria-selected="false">C++</button>
    <button type="button" role="tab" data-language-option="python" aria-selected="false">Python</button>
    <button type="button" role="tab" data-language-option="ts" aria-selected="false">TypeScript</button>
  </div>

  <div class="inline-language-panel is-active" data-language-panel="java" role="tabpanel" markdown="1">
```java
import java.util.List;

interface Node {
    void accept(NodeVisitor visitor);
}

final class AssignmentNode implements Node {
    public void accept(NodeVisitor visitor) {
        visitor.visitAssignment(this);
    }
}

final class VariableRefNode implements Node {
    public void accept(NodeVisitor visitor) {
        visitor.visitVariableRef(this);
    }
}

interface NodeVisitor {
    void visitAssignment(AssignmentNode node);
    void visitVariableRef(VariableRefNode node);
}

final class TypeCheckingVisitor implements NodeVisitor {
    public void visitAssignment(AssignmentNode node) {
        System.out.println("Type-check assignment");
    }

    public void visitVariableRef(VariableRefNode node) {
        System.out.println("Type-check variable reference");
    }
}

public class Demo {
    public static void main(String[] args) {
        List<Node> ast = List.of(new AssignmentNode(), new VariableRefNode());
        NodeVisitor typeChecker = new TypeCheckingVisitor();
        ast.forEach(node -> node.accept(typeChecker));
    }
}
```
  </div>

  <div class="inline-language-panel" data-language-panel="cpp" role="tabpanel" markdown="1">
```cpp
#include <iostream>
#include <memory>
#include <vector>

class AssignmentNode;
class VariableRefNode;

struct NodeVisitor {
    virtual ~NodeVisitor() = default;
    virtual void visit(AssignmentNode& node) = 0;
    virtual void visit(VariableRefNode& node) = 0;
};

struct Node {
    virtual ~Node() = default;
    virtual void accept(NodeVisitor& visitor) = 0;
};

class AssignmentNode : public Node {
public:
    void accept(NodeVisitor& visitor) override {
        visitor.visit(*this);
    }
};

class VariableRefNode : public Node {
public:
    void accept(NodeVisitor& visitor) override {
        visitor.visit(*this);
    }
};

class TypeCheckingVisitor : public NodeVisitor {
public:
    void visit(AssignmentNode&) override {
        std::cout << "Type-check assignment\n";
    }

    void visit(VariableRefNode&) override {
        std::cout << "Type-check variable reference\n";
    }
};

int main() {
    std::vector<std::unique_ptr<Node>> ast;
    ast.push_back(std::make_unique<AssignmentNode>());
    ast.push_back(std::make_unique<VariableRefNode>());

    TypeCheckingVisitor typeChecker;
    for (const auto& node : ast) {
        node->accept(typeChecker);
    }
}
```
  </div>

  <div class="inline-language-panel" data-language-panel="python" role="tabpanel" markdown="1">
```python
from __future__ import annotations

from abc import ABC, abstractmethod


class Node(ABC):
    @abstractmethod
    def accept(self, visitor: NodeVisitor) -> None:
        pass


class NodeVisitor(ABC):
    @abstractmethod
    def visit_assignment(self, node: AssignmentNode) -> None:
        pass

    @abstractmethod
    def visit_variable_ref(self, node: VariableRefNode) -> None:
        pass


class AssignmentNode(Node):
    def accept(self, visitor: NodeVisitor) -> None:
        visitor.visit_assignment(self)


class VariableRefNode(Node):
    def accept(self, visitor: NodeVisitor) -> None:
        visitor.visit_variable_ref(self)


class TypeCheckingVisitor(NodeVisitor):
    def visit_assignment(self, node: AssignmentNode) -> None:
        print("Type-check assignment")

    def visit_variable_ref(self, node: VariableRefNode) -> None:
        print("Type-check variable reference")


ast: list[Node] = [AssignmentNode(), VariableRefNode()]
type_checker = TypeCheckingVisitor()
for node in ast:
    node.accept(type_checker)
```
  </div>

  <div class="inline-language-panel" data-language-panel="ts" role="tabpanel" markdown="1">
```typescript
interface AstNode {
  accept(visitor: NodeVisitor): void;
}

interface NodeVisitor {
  visitAssignment(node: AssignmentNode): void;
  visitVariableRef(node: VariableRefNode): void;
}

class AssignmentNode implements AstNode {
  accept(visitor: NodeVisitor): void {
    visitor.visitAssignment(this);
  }
}

class VariableRefNode implements AstNode {
  accept(visitor: NodeVisitor): void {
    visitor.visitVariableRef(this);
  }
}

class TypeCheckingVisitor implements NodeVisitor {
  visitAssignment(node: AssignmentNode): void {
    console.log("Type-check assignment");
  }

  visitVariableRef(node: VariableRefNode): void {
    console.log("Type-check variable reference");
  }
}

const ast: AstNode[] = [new AssignmentNode(), new VariableRefNode()];
const typeChecker = new TypeCheckingVisitor();
ast.forEach((node) => node.accept(typeChecker));
```
  </div>
</div>

The collection loop owns traversal in these snippets. For a tree, choose whether the nodes, a separate iterator, or the visitor controls traversal; `accept()` does not automatically visit children. For example, a node-owned traversal might visit each child before dispatching on the parent. A visitor-controlled traversal can choose different branches or orders, at the cost of potentially repeating traversal logic across visitors.

# Consequences
*   **Adding Operations is Easy:** You can add a new operation over an object structure simply by adding a new visitor class.
*   **Gathers Related Operations:** Related behavior is localized in a single visitor class rather than spread across multiple node classes; behavior unrelated to a given operation is not entangled with it.
*   **Adding New Elements is Hard:** A relatively stable set of concrete element types makes the trade-off attractive. Adding a new element type requires modifying the visitor interface and all concrete visitors. This illustrates one side of the **[Expression Problem](https://homepages.inf.ed.ac.uk/wadler/papers/expression/expression.txt)**: supporting extensions with both new operations and new data variants while retaining static type safety and avoiding edits or recompilation of existing code. Classic Visitor makes the operation dimension easier; it does not solve both dimensions.
*   **Visiting Across Class Hierarchies:** Unlike a virtual method on `Element`, a visitor can be applied to objects whose classes do not share a common base, as long as they all implement `accept`.
*   **Accumulating State:** Visitors can accumulate state as they traverse the structure (e.g., a symbol table during type checking), avoiding both global variables and extra parameters threaded through every operation.
*   **Can Weaken Encapsulation:** To do their work, visitors typically need access to the internal state of the elements they visit. This often forces `ConcreteElement` classes to expose state through public accessors that would otherwise be private.
*   **Cyclic Dependency:** The `Visitor` interface depends on every `ConcreteElement` (via the `visit*` overloads), and every `Element` depends on `Visitor` (via `accept`). Martin's **[Acyclic Visitor](https://objectmentor.com/publications/acv.pdf)** variant breaks this cycle by giving each element type its own narrow visitor interface and checking for that interface inside `accept`. This permits partial visitors, but unsupported element/visitor combinations must be handled at runtime.
*   **Modern Alternatives:** In languages with sealed types (types with a fixed, known set of subtypes) and exhaustive pattern matching, such as Scala (`sealed trait` + `match`), Rust (`enum` + `match`), or Java 21+ (sealed interfaces + `switch` pattern matching), much of the Visitor pattern's machinery is unnecessary. A `switch` over a sealed type achieves the same separation of operations from data and is checked for exhaustiveness by the compiler. Adding a new variant still requires revisiting exhaustive matches; the operation-versus-variant trade-off remains. (GoF themselves note that languages supporting double or multiple dispatch, such as CLOS (the Common Lisp Object System), lessen the need for the Visitor pattern.)

# Related Patterns
*   **[Composite](/SEBook/designpatterns/composite.html):** Visitors can be used to apply an operation over an object structure defined by the Composite pattern.
*   **Interpreter:** Visitor can be applied to do the interpretation. Each grammar rule is a `ConcreteElement`, and an interpretation pass is a `ConcreteVisitor`.
*   **Iterator:** Separates traversal from the representation of a collection; Visitor separates type-specific operations from the element classes. GoF contrasts Visitor with its homogeneous `Iterator<Item>` interface, but a shared inheritance base is not a requirement of all modern iterators. The two patterns combine naturally: an iterator supplies each element, and `accept` selects the appropriate visitor operation.
