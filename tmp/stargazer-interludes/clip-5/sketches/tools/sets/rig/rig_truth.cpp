// rig_truth <head.dna> <raw|gui> <float|half> <frames in> <results out> : Epic's own results for control vectors.
// In: float32 per frame, all raw controls (263) or all GUI controls (174). Out per frame, float32: joint deltas as RigLogic gives them (joints x 10: t, q, s),
// blend shape weights, animated maps, and the points of the first nine meshes (cm, DNA space).
// The rig is evaluated by Epic's library (RigLogic, highest level of detail, quaternions, as Unreal's animation node does it). The skinning is written here in double precision from
// Unreal's rules: blend shapes in the bind pose; local bone = neutral translation + delta, neutral rotation x delta, scale 1 + delta; FTransform's composition; linear blend of all influences.
// neck_01, neck_02 and head also turn by the rotation that their raw controls hold (in Unreal the body's animation turns them and the rig reads it).
#include <dna/BinaryStreamReader.h>
#include <riglogic/RigLogic.h>
#include <array>
#include <cmath>
#include <cstdio>
#include <iostream>
#include <string>
#include <vector>
using V = std::array<double, 3>; using Q = std::array<double, 4>;
static Q mul(const Q& a, const Q& b) { return { a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1], a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0], a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3], a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2] }; }
static V turn(const Q& q, const V& v) { const V t{ 2*(q[1]*v[2]-q[2]*v[1]), 2*(q[2]*v[0]-q[0]*v[2]), 2*(q[0]*v[1]-q[1]*v[0]) };
    return { v[0]+q[3]*t[0]+q[1]*t[2]-q[2]*t[1], v[1]+q[3]*t[1]+q[2]*t[0]-q[0]*t[2], v[2]+q[3]*t[2]+q[0]*t[1]-q[1]*t[0] }; }
static Q unit(Q q) { double l = std::sqrt(q[0]*q[0]+q[1]*q[1]+q[2]*q[2]+q[3]*q[3]); for (auto& x : q) x /= l; return q; }
struct Bone { V t; Q q; V s; };
int main(int argc, char** argv) {
    if (argc != 6) return 2;
    auto* in = dna::FileStream::create(argv[1], trio::AccessMode::Read, trio::OpenMode::Binary);
    auto* r = dna::BinaryStreamReader::create(in, dna::DataLayer::All); r->read(); if (!dna::Status::isOk()) return 1;
    rl4::Configuration c; c.rotationType = rl4::RotationType::Quaternions; c.floatingPointType = std::string(argv[3]) == "half" ? rl4::FloatingPointType::HalfFloat : rl4::FloatingPointType::Float;
    auto* rig = rl4::RigLogic::create(r, c); auto* pose = rl4::RigInstance::create(rig); pose->setLOD(0);
    for (std::uint16_t s = 0; s < r->getRBFSolverCount(); ++s) std::fprintf(stderr, "rbf solver %s type %d distance %d normalize %d function %d twist %d auto %d radius %g threshold %g poses %zu\n", r->getRBFSolverName(s).c_str(), int(r->getRBFSolverType(s)), int(r->getRBFSolverDistanceMethod(s)),
        int(r->getRBFSolverNormalizeMethod(s)), int(r->getRBFSolverFunctionType(s)), int(r->getRBFSolverTwistAxis(s)), int(r->getRBFSolverAutomaticRadius(s)), r->getRBFSolverRadius(s), r->getRBFSolverWeightThreshold(s), r->getRBFSolverPoseIndices(s).size());
    const auto sg = r->getRotationSign(); std::fprintf(stderr, "rotation sequence %d sign %d %d %d unit %d\n", int(r->getRotationSequence()), int(sg.x), int(sg.y), int(sg.z), int(r->getRotationUnit()));
    const bool gui = std::string(argv[2]) == "gui"; const int nj = r->getJointCount(), n = gui ? r->getGUIControlCount() : r->getRawControlCount();
    const auto rest = rig->getNeutralJointValues(); std::vector<Bone> bind(nj), now(nj);
    int necks[3] = { -1, -1, -1 }, neckRaw = r->getRawControlCount() - 12; const char* nn[3] = { "neck_01", "neck_02", "head" };
    for (int j = 0; j < nj; ++j) for (int k = 0; k < 3; ++k) if (std::string(r->getJointName(j).c_str()) == nn[k]) necks[k] = j;
    auto chain = [&](const float* d, const float* raw, std::vector<Bone>& out) {
        for (int j = 0; j < nj; ++j) { const float* a = rest.data() + 10*j; const float* b = d ? d + 10*j : nullptr; Bone l;
            for (int k = 0; k < 3; ++k) { l.t[k] = double(a[k]) + (b ? b[k] : 0); l.s[k] = double(a[7+k]) + (b ? b[7+k] : 0); }
            l.q = unit({ a[3], a[4], a[5], a[6] }); if (b) l.q = unit(mul(l.q, { b[3], b[4], b[5], b[6] }));
            if (raw) for (int k = 0; k < 3; ++k) if (j == necks[k]) l.q = unit(mul(l.q, { raw[4*k], raw[4*k+1], raw[4*k+2], raw[4*k+3] }));
            const int p = r->getJointParentIndex(j); if (p == j) { out[j] = l; continue; } if (p > j) { std::cerr << "order\n"; exit(3); }
            const Bone& P = out[p]; const V m = turn(P.q, { P.s[0]*l.t[0], P.s[1]*l.t[1], P.s[2]*l.t[2] });
            out[j] = { { P.t[0]+m[0], P.t[1]+m[1], P.t[2]+m[2] }, unit(mul(P.q, l.q)), { P.s[0]*l.s[0], P.s[1]*l.s[1], P.s[2]*l.s[2] } }; } };
    chain(nullptr, nullptr, bind);
    FILE* fi = std::fopen(argv[4], "rb"); FILE* fo = std::fopen(argv[5], "wb"); std::vector<float> x(n); int frames = 0;
    while (std::fread(x.data(), 4, n, fi) == size_t(n)) {
        if (gui) { for (int i = 0; i < n; ++i) pose->setGUIControl(i, x[i]); rig->mapGUIToRawControls(pose); for (int k = 0; k < 12; ++k) pose->setRawControl(neckRaw+k, k % 4 == 3 ? 1.f : 0.f); } else for (int i = 0; i < n; ++i) pose->setRawControl(i, x[i]);
        rig->calculate(pose); const auto d = pose->getJointOutputs(); const auto w = pose->getBlendShapeOutputs(); const auto a = pose->getAnimatedMapOutputs();
        std::fwrite(d.data(), 4, d.size(), fo); std::fwrite(w.data(), 4, w.size(), fo); std::fwrite(a.data(), 4, a.size(), fo);
        chain(d.data(), gui ? nullptr : x.data() + neckRaw, now);
        for (std::uint16_t m = 0; m < 9; ++m) { const auto nv = r->getVertexPositionCount(m); std::vector<V> p(nv); for (std::uint32_t i = 0; i < nv; ++i) { const auto v = r->getVertexPosition(m, i); p[i] = { v.x, v.y, v.z }; }
            for (std::uint16_t s = 0; s < r->getBlendShapeTargetCount(m); ++s) { const double g = w[r->getBlendShapeChannelIndex(m, s)]; if (g == 0) continue; const auto at = r->getBlendShapeTargetVertexIndices(m, s); const auto X = r->getBlendShapeTargetDeltaXs(m, s), Y = r->getBlendShapeTargetDeltaYs(m, s), Z = r->getBlendShapeTargetDeltaZs(m, s);
                for (size_t i = 0; i < at.size(); ++i) { p[at[i]][0] += g*X[i]; p[at[i]][1] += g*Y[i]; p[at[i]][2] += g*Z[i]; } }
            std::vector<float> out(nv*3);
            for (std::uint32_t i = 0; i < nv; ++i) { V o{}; const auto sw = r->getSkinWeightsValues(m, i); const auto sj = r->getSkinWeightsJointIndices(m, i); double sum = 0;
                for (size_t k = 0; k < sw.size(); ++k) { const Bone& B = bind[sj[k]]; const Bone& N = now[sj[k]]; const Q inv{ -B.q[0], -B.q[1], -B.q[2], B.q[3] }; V l = turn(inv, { p[i][0]-B.t[0], p[i][1]-B.t[1], p[i][2]-B.t[2] });
                    l = turn(N.q, { l[0]*N.s[0]/B.s[0], l[1]*N.s[1]/B.s[1], l[2]*N.s[2]/B.s[2] }); for (int e = 0; e < 3; ++e) o[e] += sw[k]*(l[e]+N.t[e]); sum += sw[k]; }
                for (int e = 0; e < 3; ++e) out[3*i+e] = float(o[e]/sum); }
            std::fwrite(out.data(), 4, out.size(), fo); }
        ++frames; }
    std::fclose(fo); std::fprintf(stderr, "%d frames\n", frames); return 0;
}
