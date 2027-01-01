"""The attitudes of the four at the lounge table: who sits how, and why.

Each attitude gives the weight a place to go. Words are in table terms, see
sit_pose.place. Changes happen at moments of the story, never as fidgeting.
"""
import numpy as np
from carry_path import ease
from sit_pose import Sitting,Shift,draped,legacy,living,place,relaxed,loose,flat,renewed


def sitting(key,actor,table):
    def old(side):
        return lambda t: legacy(actor,key,side,t,table)

    def at(side,**words):
        pose = place(actor,side,table,**words)
        return lambda t: pose

    def rest(side,**words):
        """A new resting hand that still taps, counts and answers as the old row did.
        Heel and pads press a millimetre into the table top, which flattens them where they lie."""
        return living(actor,key,side,table,place(actor,side,table,rest=-.0011,heel=True,**words))

    person = SITTINGS[key](old,at,rest)
    person.phase = {'sophia':.4,'mara':1.9,'malik':3.1,'captain':4.4}[key]
    return person


# The crew is away from the screen between the opening and the return to
# the lounge (26.9 s to 522 s, but for Malik's single at 196 s). Attitudes
# change there unseen, as people do in eight minutes of listening.
UNSEEN = (300.,303.)


def sophia(old,at,rest):
    # She tells the story: the right hand lies open, palm up, as if offering it.
    telling = {
        'l':rest('l',wrist=(.11,.30,.04),aim=(-.42,.90,.17),palm=(-.12,.10,-1.),elbow=.035,
                 fingers=draped(.8,spread=(-10.,-1.,7.,15.),uneven=(-4.,0.,3.,4.))),
        'r':at('r',wrist=(.09,.285,.04),aim=(-.2,.97,.05),palm=(-.72,0.,.7),elbow=.03,
               fingers=loose(.3,thumb=(-4,2,2,14)),rest=.0004),
    }
    # The story is told. Her hands have come together, the right an open fist on its edge.
    quiet = {
        'l':rest('l',wrist=(.10,.31,.04),aim=(-.5,.86,.22),palm=(-.14,.12,-1.),elbow=.035,
                 fingers=draped(1.,spread=(-8.,0.,6.,16.),uneven=(-5.,2.,2.,-3.))),
        'r':at('r',wrist=(.135,.285,.04),aim=(-.12,.99,-.03),palm=(-1.,0.,-.4),elbow=.03,
               fingers=loose(.85),rest=.0004),
    }
    # While somebody else speaks the open hand closes and lies on its edge.
    listening = {'l':telling['l'],'r':quiet['r']}
    # Both hands down before the plate, where the flowers stand: relaxed, no two fingers alike.
    a,b = old('l')(0.),old('r')(0.)
    flowers = {
        'l':rest('l',wrist=(a.to[0],-a.to[1],.04),aim=(-.24,.95,.16),palm=(-.10,.10,-1.),
                 pole=tuple(a.pole*[1,-1,1]),fingers=draped(.75,spread=(-9.,-1.,6.,17.),uneven=(-3.,0.,5.,1.))),
        'r':rest('r',wrist=(-b.to[0],-b.to[1],.04),aim=(-.42,.9,.18),palm=(-.12,.10,-1.),
                 pole=tuple(b.pole*[-1,-1,1]),fingers=draped(1.,spread=(-6.,0.,5.,14.),uneven=(-6.,3.,0.,-4.))),
    }
    # The earlier rows: the lamp is taken from exactly this pose (carry_gesture.SEATED).
    table = {'l':old('l'),'r':old('r')}
    return Sitting('telling',{'telling':telling,'listening':listening,'quiet':quiet,'flowers':flowers,'table':table},[
        # Her first line ends at 10.3 s, where Mara asks "And? Could they?".
        Shift(10.2,11.5,'listening',arc=.006),
        # "Then you'll have to meet three friends first" (21.0): the hand opens again.
        Shift(20.6,21.5,'telling',arc=.006),
        Shift(*UNSEEN,'quiet'),
        # Malik says "Then they didn't follow them" (668.6). She lays both hands flat
        # before the plate, where the flowers will stand in a moment.
        Shift(668.9,670.9,'flowers',arc=.014,lead=('l',.35)),
        # Out of sight in her last single (681.42 to 684.33): into the row the lamp starts from.
        Shift(682.0,683.6,'table',arc=.004),
    ])


def mara(old,at,rest):
    mug = {'l':old('l'),'r':old('r')}
    # The mug is empty. The left hand has let go and the forearm takes her weight.
    leaning = {
        'l':at('l',wrist=(.17,.31,.04),aim=(-.22,.97,-.03),palm=(-1.,0.,-.55),elbow=.045,
               fingers=loose(1.2,thumb=(8,16,12,4)),rest=.0004),
        'r':old('r'),
    }
    return Sitting('mug',{'mug':mug,'leaning':leaning},[Shift(*UNSEEN,'leaning')])


def malik(old,at,rest):
    # Curious: he leans in on both forearms, the left hand an open fist on its edge.
    lean = {
        'l':at('l',wrist=(.10,.35,.040),aim=(-.55,.83,-.04),palm=(-1.,-.2,-.45),elbow=.035,
               fingers=loose(1.),rest=.0004),
        'r':rest('r',wrist=(.15,.33,.048),aim=(-.2,.97,.18),palm=(-.12,.10,-1.),elbow=.035,
                 fingers=draped(.95,spread=(-9.,-1.,7.,16.),uneven=(-6.,0.,3.,2.))),
    }
    home = old('l')(0.)
    near_l,pole_l = (home.to[0],-home.to[1],.05),tuple(home.pole*[1,-1,1])
    # Near Kite's pickup his left hand keeps its place and its taps. The right arm has
    # come back, the hand on its edge close to him.
    near = {
        'l':rest('l',wrist=near_l,aim=(-.62,.78,.18),palm=(-.16,.10,-1.),pole=pole_l,
                 fingers=draped(.9,spread=(-11.,-1.,6.,16.),uneven=(-7.,2.,5.,0.))),
        'r':at('r',wrist=(.12,.27,.046),aim=(-.45,.9,-.03),palm=(-1.,0.,-.5),elbow=.03,
               fingers=loose(1.2,thumb=(8,16,12,4)),rest=.0004),
    }
    return Sitting('lean',{'lean':lean,'near':near},[Shift(*UNSEEN,'near')])


def captain(old,at,rest):
    home = old('r')(0.)
    # The heel of the hand lies by the pickup, the fingers have let themselves down.
    # Two centimetres nearer to him than the old row: an arm almost straight throws its elbow
    # about whenever the shoulders turn.
    right = rest('r',wrist=(-home.to[0],-home.to[1]-.02,.045),aim=(-.44,.88,.20),palm=(-.10,.12,-1.),
                 pole=tuple(home.pole*[-1,-1,1]),
                 fingers=draped(.85,spread=(-11.,-2.,6.,15.),uneven=(-6.,3.,6.,2.)))
    # He sits back and listens, the left hand on his thigh.
    back = {
        'l':at('l',wrist=(.12,.20,-.20),aim=(-.3,.9,-.2),palm=(0.,0.,-1.),pole=(.4,-.6,-.7),
               fingers=relaxed(1.)),
        'r':right,
    }
    # Both hands by the pickup while Kite answers him.
    wrist = old('l')(0.)
    def edge(t):
        return left
    left = at('l',wrist=(wrist.to[0],-wrist.to[1]-.02,.04),aim=(-.3,.95,-.03),palm=(-1.,0.,-.6),
              pole=tuple(wrist.pole*[1,-1,1]),fingers=loose(.75),rest=.0004)(0.)
    table = {'l':edge,'r':right}
    return Sitting('back',{'back':back,'table':table},[Shift(*UNSEEN,'table')])


SITTINGS = dict(sophia=sophia,mara=mara,malik=malik,captain=captain)

# Lasting trunk attitude: forward pitch, lean and turn to the own left,
# both shoulders up, left shoulder above right, shoulders rounded forward.
# Each row: the attitude, and the seconds over which the trunk moves into it.
STANCES = {
    'sophia':[((2.5,.5,2.,0.,1.5,1.),None),
              ((1.5,-.8,-1.5,.5,-1.,1.5),UNSEEN),
              # Upright again as her hands come to the plate. The lamp is taken from here.
              ((0.,0.,0.,0.,0.,0.),(668.7,671.6))],
    'mara':[((2.5,-1.,0.,2.,1.,4.),None),
            ((2.,1.5,2.5,1.5,2.5,3.),UNSEEN)],
    'malik':[((2.5,-1.,-2.,1.5,-1.,3.),None),
             ((2.5,.8,1.5,1.,1.2,2.),UNSEEN)],
    'captain':[((-2.,1.5,3.,0.,-2.5,0.),None),
               ((.5,-.6,-1.,.3,.8,.8),UNSEEN)],
}


def stance(key):
    rows = STANCES[key]
    def held(t):
        value = np.array(rows[0][0],float)
        for target,(start,end) in rows[1:]:
            u = ease(t,start,end)
            value = value*(1.-u)+np.array(target,float)*u
        return value
    return held
