/**
 * The space around the board, in metres: x to the right, y up from the floor, z away from us. The wall is a plane
 * across the picture. The camera she was painted with is not quite the one of the hall.
 */
export const VIEW = {centre: 3200, eye: 1.585};
export const WALL = 8.53;
const LENS = 3500, HORIZON = 1020;

/** The painted pixel at which a place is seen, and how far away it is. */
export const seenThere = ([x, y, z]) => [VIEW.centre + LENS * x / z, HORIZON + LENS * (VIEW.eye - y) / z, z];

/** The place on the wall behind a painted pixel. */
export const onWall = ([px, py]) => [(px - VIEW.centre) * WALL / LENS, VIEW.eye - (py - HORIZON) * WALL / LENS, WALL];
