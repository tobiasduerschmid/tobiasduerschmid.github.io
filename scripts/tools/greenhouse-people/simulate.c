// Cloth over a moving body. Reads cloth.in, writes cloth.out: positions of every point for every pose.
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
typedef struct {
  float x,y,z;
} v3;

static v3 sub(v3 a,v3 b) {
  return(v3){a.x-b.x,a.y-b.y,a.z-b.z};
}

static v3 add(v3 a,v3 b) {
  return(v3){a.x+b.x,a.y+b.y,a.z+b.z};
}

static v3 mul(v3 a,float s) {
  return(v3){a.x*s,a.y*s,a.z*s};
}

static float dot(v3 a,v3 b) {
  return a.x*b.x+a.y*b.y+a.z*b.z;
}

static float len(v3 a) {
  return sqrtf(dot(a,a));
}

typedef struct {
  v3 at,ahead,right,up;
} bone;

typedef struct {
  int b;
  v3 a,c;
  float ra,rb;
  int g,b2;
} cone;

typedef struct {
  int i,b;
  v3 p;
} pin;

typedef struct {
  int a,b;
  float l,k;
} link;

static v3 place(const bone*b,v3 p) {
  return add(b->at,add(add(mul(b->right,p.x),mul(b->up,p.y)),mul(b->ahead,p.z)));
}

static v3 unit(v3 a) {
  float l=len(a);
  return mul(a,1/(l>1e-9f?l:1));
}

static bone mix(const bone*p,const bone*q,float t) {
  bone r;
  r.at=add(mul(p->at,1-t),mul(q->at,t));
  r.up=unit(add(mul(p->up,1-t),mul(q->up,t)));
  v3 a=add(mul(p->ahead,1-t),mul(q->ahead,t));
  a=unit(sub(a,mul(r.up,dot(a,r.up))));
  r.ahead=a;
  v3 u=r.up;
  r.right=(v3){u.y*a.z-u.z*a.y,u.z*a.x-u.x*a.z,u.x*a.y-u.y*a.x};
  return r;
}

int cmp(const void*a,const void*b) {
  const long*x=a,*y=b;
  return x[0]<y[0]?-1:x[0]>y[0];
}

int main(int c,char**v) {
  float G=c>1?atof(v[1]):6,BEND=c>2?atof(v[2]):.05,SLACK=c>3?atof(v[3]):1.03;
  FILE*f=fopen("cloth.in","rb");
  int h[5];
  fread(h,4,5,f);
  int n=h[0],nt=h[1],np=h[2],nc=h[3],nb=h[4];
  v3*X=malloc(n*12),*R=malloc(n*12),*V=calloc(n,12),*Q=malloc(n*12);
  int*T=malloc(nt*12),*g=malloc(n*4);
  fread(R,12,n,f);
  fread(T,12,nt,f);
  fread(g,4,n,f);
  pin*P=malloc(np*sizeof(pin));
  fread(P,sizeof(pin),np,f);
  cone*C=malloc(nc*sizeof(cone));
  fread(C,sizeof(cone),nc,f);
  bone*B0=malloc(nb*sizeof(bone));
  fread(B0,sizeof(bone),nb,f);
  int nf;
  fread(&nf,4,1,f);
  bone*F=malloc((size_t)nf*nb*sizeof(bone));
  fread(F,sizeof(bone),(size_t)nf*nb,f);
  fclose(f);
  // only some of the poses: sim G BEND SLACK first last out
  int first=c>4?atoi(v[4]):0,last=c>5?atoi(v[5]):nf;
  const char*into=c>6?v[6]:"cloth.out";
  if(last>nf)last=nf;
  F+=(size_t)first*nb;
  nf=last-first;
  // links along edges, and across them against bending
  long*E=malloc(nt*3*2*sizeof(long));
  for(int t=0;t<nt;t++)for(int k=0;k<3;k++) {
    long a=T[3*t+k],b=T[3*t+(k+1)%3],o=T[3*t+(k+2)%3];
    E[2*(3*t+k)]=(a<b?a*n+b:b*n+a);
    E[2*(3*t+k)+1]=o;
  }
  qsort(E,nt*3,2*sizeof(long),cmp);
  link*L=malloc(nt*6*sizeof(link));
  int m=0;
  for(int i=0;i<nt*3;i++) {
    int a=E[2*i]/n,b=E[2*i]%n;
    int two=i+1<nt*3&&E[2*i+2]==E[2*i];
    v3 d=sub(R[a],R[b]);
    int leg=g[a]==1&&R[a].y<.86f&&R[a].y>.3f,arm=0;
    float s=g[a]==1?1.006f:SLACK;
    if(leg) {
      float up=fabsf(d.y)/len(d);
      s=1.012f+(R[a].y<.62f?.05f:.012f)*up;
    }
    L[m++]=(link){a,b,len(d)*s,1};
    if(two) {
      int p=E[2*i+1],q=E[2*i+3];
      L[m++]=(link){p,q,len(sub(R[p],R[q]))*s,BEND};
      i++;
    }
  }
  for(int i=m-1;i>0;i--) {
    int j=rand()%(i+1);
    link t=L[i];
    L[i]=L[j];
    L[j]=t;
  }
  char*pinned=calloc(n,1);
  for(int i=0;i<np;i++)pinned[P[i].i]=1;
  memcpy(X,R,n*12);
  bone*A=malloc(nb*sizeof(bone)),*Z=malloc(nb*sizeof(bone));
  memcpy(A,B0,nb*sizeof(bone));
  const int IN=50,S=11,IT=3;
  float dt=1.f/60/S;
  FILE*o=fopen(into,"wb");
  v3 zero=F[0].at;
  for(int b=0;b<nb;b++)B0[b].at=add(B0[b].at,(v3){zero.x,0,zero.z}),A[b].at=B0[b].at;
  for(int i=0;i<n;i++)X[i]=add(R[i],(v3){zero.x,0,zero.z});
  for(int fr=0;fr<nf+IN;fr++) {
    const bone*K0,*K1;
    for(int s=0;s<S;s++) {
      float t=(s+1.f)/S;
      for(int b=0;b<nb;b++) {
        if(fr<IN) {
          float u=(fr+t)/IN;
          u=u*u*(3-2*u);
          Z[b]=mix(&B0[b],&F[b],u);
        }
        else {
          int k=fr-IN;
          Z[b]=mix(&F[(size_t)(k?k-1:0)*nb+b],&F[(size_t)k*nb+b],t);
        }
      }
      for(int i=0;i<n;i++) {
        Q[i]=X[i];
        V[i].y-=G*dt;
        V[i]=mul(V[i],1-(g[i]==1?3.f:1.4f)*dt);
        X[i]=add(X[i],mul(V[i],dt));
      }
      for(int i=0;i<np;i++)X[P[i].i]=place(&Z[P[i].b],P[i].p);
      for(int it=0;it<IT;it++) {
        for(int i=0;i<m;i++) {
          link*l=&L[i];
          v3 d=sub(X[l->a],X[l->b]);
          float e=len(d),x=e-l->l,k=l->k;
          if(k>=1)k=x>0?.9f:.35f;
          float wa=!pinned[l->a],wb=!pinned[l->b],w=wa+wb;
          if(w==0||e<1e-7f)continue;
          v3 q=mul(d,k*x/e/w);
          X[l->a]=sub(X[l->a],mul(q,wa));
          X[l->b]=add(X[l->b],mul(q,wb));
        }
      }
      for(int j=0;j<nc;j++) {
        cone*k=&C[j];
        v3 a=place(&Z[k->b],k->a),b=place(&Z[k->b2],k->c),a0=place(&A[k->b],k->a),b0=place(&A[k->b2],k->c),ab=sub(b,a);
        float aa=dot(ab,ab);
        float mx=fmaxf(k->ra,k->rb)+.03f;
        for(int i=0;i<n;i++) {
          if(!(g[i]&k->g)||pinned[i])continue;
          v3 p=sub(X[i],a);
          float u=dot(p,ab)/aa;
          u=u<0?0:u>1?1:u;
          v3 q=sub(p,mul(ab,u));
          float r=k->ra+(k->rb-k->ra)*u+.004f,d2=dot(q,q);
          if(d2>=r*r)continue;
          float d=sqrtf(d2);
          v3 nrm=mul(q,1/(d>1e-6f?d:1));
          X[i]=add(X[i],mul(nrm,r-d));
          v3 moved=sub(add(a,mul(ab,u)),add(a0,mul(sub(b0,a0),u)));
          v3 rel=sub(sub(X[i],Q[i]),moved);
          rel=sub(rel,mul(nrm,dot(rel,nrm)));
          X[i]=sub(X[i],mul(rel,.35f));
        }
      }
      for(int i=0;i<n;i++) {
        V[i]=mul(sub(X[i],Q[i]),1/dt);
        float s2=len(V[i]);
        if(s2>6)V[i]=mul(V[i],6/s2);
      }
      memcpy(A,Z,nb*sizeof(bone));
    }
    if(fr>=IN)fwrite(X,12,n,o);
  }
  fclose(o);
  printf("%d points, %d links, %d poses\n",n,m,nf);
}
