// How much of the sky each point sees. ao.in: n, nt, frames, directions; triangles; directions (xyz,w); then per frame positions and normals. ao.out: per frame sky (cosine weighted), and whether seen from anywhere.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <pthread.h>
#define Z 384
int n,nt,nf,nd;
int*T;
float*D,*P,*O,*S;
static void run(int f) {
  float*x=P+(size_t)f*n*6,*o=O+(size_t)f*n,*seen=S+(size_t)f*n;
  float*zb=malloc(Z*Z*4),*q=malloc(n*12),*w=calloc(n,4);
  for(int d=0;d<nd;d++) {
    float*k=D+4*d,ux,uy,uz;
    float ax=fabsf(k[1])<.9f?0:1,ay=1-ax;
    ux=ay*k[2]-0;
    uy=-ax*k[2];
    uz=ax*k[1]-ay*k[0];
    float l=sqrtf(ux*ux+uy*uy+uz*uz);
    ux/=l;
    uy/=l;
    uz/=l;
    float vx=k[1]*uz-k[2]*uy,vy=k[2]*ux-k[0]*uz,vz=k[0]*uy-k[1]*ux;
    float lo0=1e9,hi0=-1e9,lo1=1e9,hi1=-1e9;
    for(int i=0;i<n;i++) {
      float*p=x+6*i;
      q[3*i]=p[0]*ux+p[1]*uy+p[2]*uz;
      q[3*i+1]=p[0]*vx+p[1]*vy+p[2]*vz;
      q[3*i+2]=p[0]*k[0]+p[1]*k[1]+p[2]*k[2];
      lo0=fminf(lo0,q[3*i]);
      hi0=fmaxf(hi0,q[3*i]);
      lo1=fminf(lo1,q[3*i+1]);
      hi1=fmaxf(hi1,q[3*i+1]);
    }
    float s=(Z-3)/fmaxf(hi0-lo0,hi1-lo1);
    for(int i=0;i<n;i++) {
      q[3*i]=(q[3*i]-lo0)*s+1;
      q[3*i+1]=(q[3*i+1]-lo1)*s+1;
    }
    for(int i=0;i<Z*Z;i++)zb[i]=-1e9;
    for(int t=0;t<nt;t++) {
      float*a=q+3*T[3*t],*b=q+3*T[3*t+1],*c=q+3*T[3*t+2];
      float A=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
      if(fabsf(A)<1e-9f)continue;
      int x0=ceilf(fminf(a[0],fminf(b[0],c[0]))-.3f),x1=floorf(fmaxf(a[0],fmaxf(b[0],c[0]))+.3f),y0=ceilf(fminf(a[1],fminf(b[1],c[1]))-.3f),y1=floorf(fmaxf(a[1],fmaxf(b[1],c[1]))+.3f);
      for(int yy=y0;yy<=y1;yy++)for(int xx=x0;xx<=x1;xx++) {
        float u=((b[0]-xx)*(c[1]-yy)-(b[1]-yy)*(c[0]-xx))/A,v=((c[0]-xx)*(a[1]-yy)-(c[1]-yy)*(a[0]-xx))/A,r=1-u-v;
        if(u<-.02f||v<-.02f||r<-.02f)continue;
        float z=u*a[2]+v*b[2]+r*c[2];
        if(z>zb[yy*Z+xx])zb[yy*Z+xx]=z;
      }
    }
    for(int i=0;i<n;i++) {
      float*p=x+6*i;
      float c=p[3]*k[0]+p[4]*k[1]+p[5]*k[2];
      if(c<-.15f)continue;
      float X=q[3*i]+(p[3]*ux+p[4]*uy+p[5]*uz)*.008f*s,Y=q[3*i+1]+(p[3]*vx+p[4]*vy+p[5]*vz)*.008f*s;
      int xx=X+.5f,yy=Y+.5f;
      if(xx<0||yy<0||xx>=Z||yy>=Z)xx=yy=0;
      int open=q[3*i+2]+.012f>zb[yy*Z+xx];
      if(open)seen[i]+=1;
      if(c>0&&k[3]>0) {
        w[i]+=c*k[3];
        if(open)o[i]+=c*k[3];
      }
    }
  }
  for(int i=0;i<n;i++)o[i]=w[i]>0?o[i]/w[i]:0;
  free(zb);
  free(q);
  free(w);
}

static int nextf=0;
static pthread_mutex_t m=PTHREAD_MUTEX_INITIALIZER;
static void*work(void*a) {
  for(;;) {
    pthread_mutex_lock(&m);
    int f=nextf++;
    pthread_mutex_unlock(&m);
    if(f>=nf)return 0;
    run(f);
  }
}

int main() {
  FILE*f=fopen("ao.in","rb");
  int h[4];
  fread(h,4,4,f);
  n=h[0];
  nt=h[1];
  nf=h[2];
  nd=h[3];
  T=malloc(nt*12);
  D=malloc(nd*16);
  P=malloc((size_t)nf*n*24);
  fread(T,12,nt,f);
  fread(D,16,nd,f);
  fread(P,24,(size_t)nf*n,f);
  fclose(f);
  O=calloc((size_t)nf*n,4);
  S=calloc((size_t)nf*n,4);
  pthread_t t[8];
  for(int i=0;i<8;i++)pthread_create(t+i,0,work,0);
  for(int i=0;i<8;i++)pthread_join(t[i],0);
  f=fopen("ao.out","wb");
  fwrite(O,4,(size_t)nf*n,f);
  fwrite(S,4,(size_t)nf*n,f);
  fclose(f);
  return 0;
}
