// A thin sheet of cloth that is a little longer than what it lies on. It comes
// to rest where bending, stretching and the body below it balance, and what
// remains are its wrinkles. See sheet.py. All fields are HEIGHT rows of WIDTH
// numbers and go on over their edges. Heights are in cells of the grid.
//
//   sheet     the heights, given as a first guess and returned at rest
//   ground    the body below
//   surplus   by which share the cloth is too long there
//   push      direction in which it is pushed together, in radians
//   spacing   from one wrinkle to the next, in cells
#include <math.h>
#include <stdlib.h>

static float *field(int count) { return calloc(count, sizeof(float)); }

void rest(int height, int width, float *sheet, const float *ground, const float *surplus, const float *push,
          const float *spacing, int rounds, float force, float tension, float lift) {
  const int count = height*width;
  float *hold = field(count), *steep = field(count), *drive = field(count), *taut = field(count), *pushX = field(count),
    *pushY = field(count), *flowX = field(count), *flowY = field(count), *bend = field(count), *mean = field(count),
    *spread = field(count), *across = field(count);
  int *before = malloc(width*sizeof(int)), *after = malloc(width*sizeof(int));
  for (int x = 0; x < width; x++) { before[x] = (x+width-1)%width; after[x] = (x+1)%width; }

  for (int i = 0; i < count; i++) {
    float wave = 6.2831853f/spacing[i], on = surplus[i]/.006f;
    on = on > 1 ? 1 : on < 0 ? 0 : on;
    hold[i] = wave*wave*wave*wave;
    drive[i] = force*wave*wave;
    steep[i] = drive[i]/fmaxf(surplus[i], 1e-3f)*on;
    drive[i] *= on;
    taut[i] = tension*wave*wave;
    pushX[i] = cosf(push[i]);
    pushY[i] = sinf(push[i]);
  }
  // Across the push the cloth keeps the slope of the body.
  for (int y = 0; y < height; y++) {
    int above = ((y+height-1)%height)*width, below = ((y+1)%height)*width, row = y*width;
    for (int x = 0; x < width; x++) {
      float gx = .5f*(ground[row+after[x]]-ground[row+before[x]]), gy = .5f*(ground[below+x]-ground[above+x]);
      across[row+x] = -gx*pushY[row+x]+gy*pushX[row+x];
    }
  }

  for (int round = 0; round < rounds; round++) {
    for (int y = 0; y < height; y++) {
      int above = ((y+height-1)%height)*width, below = ((y+1)%height)*width, row = y*width;
      for (int x = 0; x < width; x++) {
        int i = row+x;
        float gx = .5f*(sheet[row+after[x]]-sheet[row+before[x]]), gy = .5f*(sheet[below+x]-sheet[above+x]);
        float along = gx*pushX[i]+gy*pushY[i], side = -gx*pushY[i]+gy*pushX[i];
        // Too long cloth wants to stand steep, but no steeper than it is long.
        float p = (steep[i]*.5f*along*along-drive[i])*along, t = taut[i]*(side-across[i]);
        flowX[i] = p*pushX[i]-t*pushY[i];
        flowY[i] = p*pushY[i]+t*pushX[i];
        float over = sheet[i]-ground[i];
        bend[i] = (sheet[row+after[x]]-ground[row+after[x]])+(sheet[row+before[x]]-ground[row+before[x]])
          +(sheet[below+x]-ground[below+x])+(sheet[above+x]-ground[above+x])-4*over;
      }
    }
    // Steps shrink towards the end, so that the sheet comes to rest.
    float step = .02f*(round < rounds*.6f ? 1.f : (rounds-round)/(rounds*.4f)+.05f);
    for (int y = 0; y < height; y++) {
      int above = ((y+height-1)%height)*width, below = ((y+1)%height)*width, row = y*width;
      for (int x = 0; x < width; x++) {
        int i = row+x;
        // Held firmly from below and loosely from above: folds stand up,
        // hollows rest on the body.
        float over = sheet[i]-ground[i], firm = over > 0 ? lift*hold[i] : 1.9f*hold[i];
        float g = -.5f*(flowX[row+after[x]]-flowX[row+before[x]]+flowY[below+x]-flowY[above+x])
          +bend[row+after[x]]+bend[row+before[x]]+bend[below+x]+bend[above+x]-4*bend[i]+firm*over;
        mean[i] = .9f*mean[i]+.1f*g;
        spread[i] = .99f*spread[i]+.01f*g*g;
        sheet[i] -= step*mean[i]/(sqrtf(spread[i])+1e-4f);
      }
    }
  }
  float *all[] = { hold, steep, drive, taut, pushX, pushY, flowX, flowY, bend, mean, spread, across };
  for (int i = 0; i < 12; i++) free(all[i]);
  free(before);
  free(after);
}
