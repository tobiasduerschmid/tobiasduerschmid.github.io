import bpy
tree=bpy.data.node_groups.new('Lens','CompositorNodeTree')
node=tree.nodes.new('CompositorNodeGlare')
print([prop.identifier for prop in node.bl_rna.properties][-23:])
print([(i.name,str(getattr(i,'default_value',''))) for i in node.inputs])
print(bpy.app.version_string)
