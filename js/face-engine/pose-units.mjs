// How far one pose unit turns the head and the eye. The shaders and the
// code that aims the eyes read the same numbers, so they cannot drift apart.

// Radians the skull turns per unit of each head control.
export const headRadians = { turn:.279, nod:.228, incline:.027 };

// Radians that the crown leans aside with one unit of a turn, because the joints
// of a neck are slanted.
export const coupledRoll = .037;

// The two joints that carry the head, in millimetres of the skull with y
// down and z forward: under the skull, and the middle of the lower neck.
export const skullJoints = { atlas:[0,20,-25], base:[0,105,-45] };

// Share of every head rotation that the lower neck takes.
export const neckShare = .35;

// Portrait units the chest rises from an empty to a full breath.
export const chestRise = 9;

// Share of the chest's rise that reaches the head. The neck takes the rest.
export const headCarry = .35;

// Distance from the centre of the eyeball to the iris, in iris radii.
export const globeRadius = 2.45;

// Iris travel per unit of gaze, in iris radii. Each camera has its own
// fit, because the lids leave a different amount of the eye uncovered.
export const gazeArc = {
  portraitX:.77, portraitSideLit:.51, portraitLow:.46, receiverX:.63, receiverY:.56,
};

// Share of the vertical travel left to eyes photographed looking up.
export const raisedTravel = .80;

// How far the lower lid drops under an eye that looks far down, in iris radii. On a real
// face it follows about half as far as the upper lid does.
export const lowerLidGives = .27;

// The gaze names a target in the cabin. The eye undoes the head's turn in
// radians on its globe. The lid follows in gaze units, where a small
// rotation is worth globeRadius/arcY units. `yaw` and `pitch` are the
// radians the head has turned towards positive look and down.
export function sightline({ look, down, follow }, [yaw, pitch], arcY) {
  return { look:[look,down], counter:[yaw,pitch], lid:follow-pitch*globeRadius/arcY };
}
