"""Fine drifting ripples and short-lived plankton triggered by two impacts."""
from coordinates import MATERIALS
from optics import Graph
from stagecraft import knob
from dusk import soft, vector
from seamotion import tide_time


class Ocean(Graph):
    def __init__(self,frames):
        super().__init__('The tide · waves, flight and wake',(.003,.037,.066),.068,.155)
        self.frames=frames
        self.seconds=knob(self.tree,'Time from the glide',frames,tide_time)
        self.dark=knob(self.tree,'Stars overhead',frames,lambda f:1.-f['twilight'])
        self.position=self.node('NewGeometry').outputs['Position']
        x,y,_=self.separate(self.position)
        self.x=x
        self.z=self.mul(y,-1.)

    def add(self,a,*rest):
        for b in rest:a=self.math('ADD',a,b)
        return a

    def mul(self,a,*rest):
        for b in rest:a=self.math('MULTIPLY',a,b)
        return a

    def sub(self,a,b): return self.math('SUBTRACT',a,b)
    def square(self,r): return self.mul(r,r)
    def bell(self,r): return self.math('EXPONENT',self.mul(-1.,self.square(r)))

    def pulse(self,u,v,t):
        age=self.sub(self.seconds,t)
        elapsed=self.math('MAXIMUM',age,0.)
        dx=self.sub(self.sub(self.x,u),self.mul(.26,elapsed))
        dz=self.sub(self.z,v)
        r=self.math('SQRT',self.add(self.square(dx),self.square(dz)))
        span=self.sub(r,self.mul(.71,elapsed))
        amplitude=self.mul(soft(self,-.23,.083,age),self.math('EXPONENT',self.mul(-1.044,elapsed)))
        line=self.bell(self.math('DIVIDE',span,self.add(.29,self.mul(.134,elapsed))))
        crest=self.add(.59,self.mul(.41,self.math('COSINE',self.mul(14.,span))))
        core=self.bell(self.math('DIVIDE',r,self.add(.27,self.mul(.43,elapsed))))
        return self.mul(amplitude,self.add(self.mul(line,crest),self.mul(.74,core)))

    def trail(self):
        px,pz,time,power=[knob(self.tree,'Wake · '+name,self.frames,lambda e:e['trail'][i])
                          for i,name in enumerate(('Longitude','Latitude','Age','Response'))]
        dx=self.sub(self.x,px)
        dz=self.sub(self.z,pz)
        slope=self.sub(.25,self.mul(.2125,time))
        across=self.add(self.sub(dz,self.mul(slope,dx)),self.mul(.0511,self.square(dx)))
        width=self.add(.091,self.mul(.109,self.math('ABSOLUTE',dx)))
        body=self.bell(self.math('DIVIDE',across,width))
        tail=self.bell(self.mul(.98,self.math('MINIMUM',0.,dx)))
        nose=self.bell(self.mul(4.,self.math('MAXIMUM',0.,dx)))
        return self.mul(power,body,tail,nose)

    def tide(self,scale,start,drift,reverse=False):
        x,z=(self.z,self.x) if reverse else (self.x,self.z)
        u=self.add(self.mul(x,scale),start[0],self.mul(self.seconds,drift[0]))
        v=self.add(self.mul(z,scale),start[1],self.mul(self.seconds,drift[1]))
        lookup=self.texture(MATERIALS/'listeners-ripples.webp',vector(self,u,v,0.))
        return [self.sub(h,.5) for h in self.separate(lookup)]

    def lens(self,contacts):
        a=self.tide(.0137,(.39,.62),(-.00149,.00101))
        b=self.tide(.071,(-.04,.31),(-.00167,.00547),True)
        c=self.tide(.421,(.72,-.23),(-.011,.028))
        event=self.add(self.trail(),*(self.pulse(*entry) for entry in contacts))
        def shift(i):
            return self.mul(8.,self.add(self.mul(.0118,a[i]),self.mul(.00679,b[1-i]),self.mul(.00591,c[i])))
        tilt=vector(self,shift(0),self.mul(-1.,shift(1)),0.)
        normal=self.node('VectorMath','Drift across swell',operation='ADD')
        self.link(self.node('NewGeometry').outputs['Normal'],normal.inputs[0])
        self.link(tilt,normal.inputs[1])
        ripple=self.bump(event,.009,.73,normal.outputs[0])
        self.set('Normal',ripple)
        self.set('Coat Normal',ripple)
        self.set('IOR',1.34)
        self.set('Coat Weight',.42)
        self.set('Coat Roughness',.046)
        self.set('Transmission Weight',.58)
        distance=self.node('CameraData').outputs['View Distance']
        shallow=self.math('EXPONENT',self.mul(-.138,distance))
        drift=self.sub(self.x,self.mul(.027,self.seconds))
        strip=self.add(self.z,self.mul(.016,self.seconds),1.62,self.mul(.49,drift),
                       self.mul(.33,self.math('SINE',self.mul(3.,drift))))
        ridge=self.bell(self.math('DIVIDE',strip,.31))
        edge=soft(self,.2,.7,self.add(.35,b[2],self.mul(.73,a[2])))
        spark=self.math('POWER',self.math('MAXIMUM',0.,self.add(.765,self.mul(.85,c[2]),self.mul(.28,b[2]))),9.)
        burst=self.mul(event,self.add(.27,self.mul(3.7,self.math('MAXIMUM',0.,self.add(a[0],self.mul(.37,c[2]))))))
        response=self.add(self.mul(self.dark,.15,spark,shallow),
                          self.mul(self.dark,.31,ridge,edge,edge),burst)
        deep=self.mix((.001,.006,.018),(.0008,.046,.071),shallow)
        self.illuminate(self.mix(deep,(.04,.77,1.22),response,'ADD','Luminescent edge'))
        mat=self.finish()
        mat.cycles.emission_sampling='NONE'
        return mat
