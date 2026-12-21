---
title: "UML Editor"
layout: sebook
permalink: /SEBook/tools/uml-editor
hide_archuml: true
---

# UML Editor

Create diagrams from a blank ArchUML model (ArchUML is the text-based diagram notation used on this site). This editor supports every ArchUML diagram type: UML diagrams plus freeform diagrams, Git graphs, folder trees, Venn diagrams, entity-relationship (ER) diagrams, and Class-Responsibility-Collaborator (CRC) cards. CRC cards record a class name, responsibilities, and collaborators; see the [CRC card syntax reference](/SEBook/tools/uml-reference#crc-cards).

{% include uml-editor.html types="class,sequence,state,component,deployment,usecase,activity,freeform,gitgraph,folder-tree,venn,er,crc" default_type="class" default_layout="square" start="empty" persistence="false" reset_label="Empty" reset_title="Discard your current draft and return to an empty diagram" %}
