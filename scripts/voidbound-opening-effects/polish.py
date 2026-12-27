"""Cleans takes and finishes the effects."""
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve
R = 48000
def clean(x, strength=2.2, floor=-26):
    """Takes out the steady noise under a sound. What is there in the quietest tenth of the take is noise; each pitch opens only while something stands clear above it, and opens and closes softly, so that nothing bubbles."""
    n, h = 2048, 512; w = np.sqrt(np.hanning(n+1)[:-1]); p = np.pad(x, ((n, 2*n), (0, 0))); at = np.arange(0, len(p)-n, h); F = np.fft.rfft(p[at[:, None]+np.arange(n)]*w[None, :, None], axis=1); A = np.abs(F).mean(2); loud = A.sum(1); on = loud > loud.max()*1e-4
    noise = np.percentile(A[on], 10, axis=0); noise = np.convolve(np.pad(noise, 6, 'edge'), np.ones(13)/13, 'valid'); G = np.clip(1-(strength*noise/np.maximum(A, 1e-12))**2, 0, 1)**.5
    G = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 3, 'edge'), np.hanning(9)[1:-1]/np.hanning(9).sum(), 'valid'), 1, G)
    for k in range(1, len(G)): G[k] = np.maximum(G[k], .80*G[k-1])
    G = 10**(floor/20)+(1-10**(floor/20))*G; y = np.zeros_like(p); parts = np.fft.irfft(F*G[..., None], n, axis=1)*w[None, :, None]
    for k, i in enumerate(at): y[i:i+n] += parts[k]
    return y[n:n+len(x)]/2
def room(x, seconds, wet, top, seed, first=.012):
    """The place around a sound: a few early echoes and a soft tail, different on both sides."""
    g = np.random.default_rng(seed); n = int(seconds*1.3*R); t = np.arange(n)/R; tail = g.standard_normal((n, 2))*np.exp(-6.9*t/seconds)[:, None]*np.clip((t-first)/.03, 0, 1)[:, None]
    for c in (0, 1):
        for at in np.sort(g.uniform(first, .07, 5)): tail[int(at*R), c] += 9*np.exp(-at*20)*g.choice([-1, 1])
    tail = sosfiltfilt(butter(2, [140, top], 'band', fs=R, output='sos'), tail, axis=0); tail /= np.sqrt((tail**2).sum(0)); return x+10**(wet/20)*np.stack([fftconvolve(x[:, c], tail[:, c])[:len(x)] for c in (0, 1)], 1)
def follow(e, up, down):
    out = np.zeros_like(e); a = 0.; u, d = np.exp(-1/(up*1000)), np.exp(-1/(down*1000))
    for i, v in enumerate(e): k = u if v > a else d; a = k*a+(1-k)*v; out[i] = a
    return out
def envelope(x, up, down): h = R//1000; e = np.sqrt((x[:len(x)//h*h]**2).mean(1).reshape(-1, h).mean(1)); return np.interp(np.arange(len(x)), np.arange(len(e))*h+h/2, follow(e, up, down))
def finish(x):
    """Sharpness between 2.5 and 6 kHz steps back while it sticks out; quiet and loud move a little closer together; no peak above -5 dB."""
    sharp = sosfiltfilt(butter(2, [2500, 6000], 'band', fs=R, output='sos'), x, axis=0); s, a = envelope(sharp, .002, .06), envelope(x, .002, .06); x = x-sharp*(np.clip((s/np.maximum(a, 1e-6)-.42)/.4, 0, .5))[:, None]
    e = 20*np.log10(envelope(x, .015, .25)+1e-6); x = x*10**(-np.clip((e+34)*.25, 0, 2.5)/20)[:, None]
    x = sosfilt(butter(2, 36, 'high', fs=R, output='sos'), x, axis=0); top = 10**(-5/20); knee = .7*top; m = np.abs(x); return np.where(m > knee, np.sign(x)*(knee+(top-knee)*np.tanh((m-knee)/(top-knee))), x)
