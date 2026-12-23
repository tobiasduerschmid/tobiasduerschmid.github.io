// Every surface of the space telescope has one of these finishes. The mesh
// carries the number and the shader looks up how the surface takes light.
export const finishes=Object.fromEntries(['carbon','aluminium','titanium','steel','anodized','blackBox','beryllium','gold','brass',
  'primary','secondary','silverFoil','amberFoil','blackFoil','tape','whitePaint','cells','label','whiteWire','amberWire','blackWire',
  'handrail','glass','heatTint','kapton','goldFoil'].map((name,i)=>[name,i]));
