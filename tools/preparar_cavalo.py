"""Converte o GLB bruto do cavalo em public/models/cavalo.bin:
corta a base antiga, tira a rebarba do focinho, realça os entalhes, subdivide e calcula sombra de contato.
Uso: python tools/preparar_cavalo.py"""
import struct, json, numpy as np, scipy.sparse as sp
b = open('Imagens peças/sample.glb', 'rb').read()
n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+n]); B = b[28+n:]
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return np.frombuffer(B, {5126: '<f4', 5125: '<u4'}[a['componentType']],
                         a['count'] * {'VEC3': 3, 'SCALAR': 1}[a['type']], o)
p = j['meshes'][0]['primitives'][0]
P = acc(p['attributes']['POSITION']).reshape(-1, 3).astype(float)
F = acc(p['indices']).reshape(-1, 3)
_, first, inv = np.unique(np.round(P, 5), axis=0, return_index=True, return_inverse=True)
P = P[first]; F = inv.ravel()[F]
F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]

def lap(F, N):
    i = np.r_[F[:, 0], F[:, 1], F[:, 2]]; k = np.r_[F[:, 1], F[:, 2], F[:, 0]]
    A = sp.coo_matrix((np.ones(len(i)*2), (np.r_[i, k], np.r_[k, i])), (N, N)).tocsr(); A.data[:] = 1
    return sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
L = lap(F, len(P))
def taubin(P, it, w=1.0):
    Q = P.copy(); w = np.broadcast_to(w, len(P))[:, None]
    for _ in range(it):
        Q += .5*w*(L@Q-Q); Q -= .52*w*(L@Q-Q)
    return Q
# focinho: suaviza a rebarba
sm = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
muz = sm(-.17, -.215, P[:, 0]) * sm(.05, .08, P[:, 1])
P = taubin(P, 14, muz)
P = taubin(P, 1)
# realce dos entalhes (máscara de nitidez na geometria)
Q = P.copy()
for _ in range(8): Q = Q + .5*(L@Q-Q)
d = np.clip(P-Q, -.006, .006)
P = P + .7*d*(1-muz)[:, None]
# puxa a ponta da crina para dentro da base
k = sm(.08, -.06, P[:, 1]); x = P[:, 0]
P[:, 0] = np.where(x > .15, x - k*.45*(x-.15), x)

C = P[F].mean(1)
keep = (C[:, 1] > -.133) | ((C[:, 0] > .148) & (C[:, 1] > -.178))
F = F[keep]; u, inv = np.unique(F, return_inverse=True); P = P[u]; F = inv.reshape(-1, 3)

# subdivisão de Loop
N = len(P)
E = np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); op = np.r_[F[:, 2], F[:, 0], F[:, 1]]
ue, ei, cnt = np.unique(E, axis=0, return_inverse=True, return_counts=True); ei = ei.ravel()
so = np.zeros((len(ue), 3)); np.add.at(so, ei, P[op])
ep = np.where((cnt == 2)[:, None], .375*(P[ue[:, 0]]+P[ue[:, 1]])+.125*so, .5*(P[ue[:, 0]]+P[ue[:, 1]]))
L = lap(F, N); val = np.diff(L.indptr)
beta = np.where(val == 3, 3/16, 3/(8*np.maximum(val, 1)))*val
bd = np.zeros(N, bool); bd[ue[cnt == 1]] = True
V = np.where(bd[:, None], P, P*(1-beta)[:, None] + (L@P)*beta[:, None])
m = len(F); a, bb, c = N+ei[:m], N+ei[m:2*m], N+ei[2*m:]
F = np.r_[np.c_[F[:, 0], a, c], np.c_[F[:, 1], bb, a], np.c_[F[:, 2], c, bb], np.c_[a, bb, c]]
P = np.r_[V, ep]
fn = np.cross(P[F[:, 1]]-P[F[:, 0]], P[F[:, 2]]-P[F[:, 0]])
NR = np.zeros_like(P)
for q in range(3): np.add.at(NR, F[:, q], fn)
NR /= np.linalg.norm(NR, axis=1)[:, None] + 1e-12

# oclusão ambiente: visibilidade a partir de várias direções
rng = np.random.default_rng(1); w = rng.dirichlet([1, 1, 1], (6, len(F)))
pts = np.concatenate([P] + [(P[F]*w[q][:, :, None]).sum(1) for q in range(6)])
D = 160; ii = np.arange(D)+.5; ph = np.arccos(1-1.5*ii/D); th = np.pi*(1+5**.5)*ii
dirs = np.c_[np.cos(th)*np.sin(ph), np.cos(ph), np.sin(th)*np.sin(ph)]
s = np.zeros(len(P)); t = np.zeros(len(P)); G = 150
for d in dirs:
    e1 = np.cross(d, [.3, .1, .9]); e1 /= np.linalg.norm(e1); e2 = np.cross(d, e1)
    g = lambda X: (np.clip((X@e1+.75)/1.5*G, 0, G-1).astype(int)*G+np.clip((X@e2+.75)/1.5*G, 0, G-1).astype(int))
    z = np.full(G*G, -9.); np.maximum.at(z, g(pts), pts@d)
    co = np.clip(NR@d, 0, 1); X = P+NR*.012
    s += co*(X@d > z[g(X)]-.012); t += co
ao = s/np.maximum(t, 1e-6)
L = lap(F, len(P))
for _ in range(2): ao = .5*ao+.5*(L@ao)
ao = np.clip(ao/np.percentile(ao, 90), 0, 1)
with open('public/models/cavalo.bin', 'wb') as f:
    f.write(struct.pack('<II', len(P), len(F)*3))
    for arr in (P, NR, ao): f.write(arr.astype('<f4').tobytes())
    f.write(F.astype('<u4').tobytes())
print(len(P), 'vertices', len(F), 'triangulos', P.min(0), P.max(0), 'ao', np.percentile(ao, [1, 25, 50, 90]))
