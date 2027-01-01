// dna_dump <in.dna> <out folder> [meshes = 9]: everything of a MetaHuman head DNA that a face needs, as plain arrays, read with Epic's own reader.
//   dna.json   names and counts, and for every array its file, type and shape;  *.bin  little-endian arrays.
// No table is interpreted here; compile_rig.py turns them into the browser's packet.
#include <dna/BinaryStreamReader.h>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>
using std::uint16_t; using std::uint32_t;
static std::string folder; static std::ofstream js; static bool first = true;
template<class T> const char* type(); template<> const char* type<float>() { return "<f4"; } template<> const char* type<uint16_t>() { return "<u2"; } template<> const char* type<uint32_t>() { return "<u4"; }
template<class T> void put(const std::string& name, const T* data, size_t n) {
    std::ofstream f(folder + "/" + name + ".bin", std::ios::binary); f.write(reinterpret_cast<const char*>(data), n * sizeof(T));
    js << (first ? "" : ",\n") << "  \"" << name << "\": [\"" << type<T>() << "\", " << n << "]"; first = false;
}
template<class V> void view(const std::string& name, const V& v) { put(name, v.data(), v.size()); }
template<class T> void vec(const std::string& name, const std::vector<T>& v) { put(name, v.data(), v.size()); }
template<class F> void names(const char* key, int n, F f) { js << ",\n \"" << key << "\": ["; for (int i = 0; i < n; ++i) js << (i ? "," : "") << "\"" << f(uint16_t(i)).c_str() << "\""; js << "]"; }
int main(int argc, char** argv) {
    if (argc < 3) { std::cerr << "dna_dump in.dna folder [meshes]\n"; return 2; }
    folder = argv[2]; const int meshes = argc > 3 ? std::stoi(argv[3]) : 9;
    auto stream = pma::makeScoped<dna::FileStream>(argv[1], trio::AccessMode::Read, trio::OpenMode::Binary);
    auto r = pma::makeScoped<dna::BinaryStreamReader>(stream.get(), dna::DataLayer::All); r->read();
    if (!dna::Status::isOk()) { std::cerr << dna::Status::get().message << "\n"; return 1; }
    js.open(folder + "/dna.json"); js << "{\"array\": {\n";
    view("gui.in", r->getGUIToRawInputIndices()); view("gui.out", r->getGUIToRawOutputIndices()); view("gui.from", r->getGUIToRawFromValues());
    view("gui.to", r->getGUIToRawToValues()); view("gui.slope", r->getGUIToRawSlopeValues()); view("gui.cut", r->getGUIToRawCutValues());
    view("psd.row", r->getPSDRowIndices()); view("psd.col", r->getPSDColumnIndices()); view("psd.value", r->getPSDValues());
    view("shape.lods", r->getBlendShapeChannelLODs()); view("shape.in", r->getBlendShapeChannelInputIndices()); view("shape.out", r->getBlendShapeChannelOutputIndices());
    view("map.lods", r->getAnimatedMapLODs()); view("map.in", r->getAnimatedMapInputIndices()); view("map.out", r->getAnimatedMapOutputIndices());
    view("map.from", r->getAnimatedMapFromValues()); view("map.to", r->getAnimatedMapToValues()); view("map.slope", r->getAnimatedMapSlopeValues()); view("map.cut", r->getAnimatedMapCutValues());
    std::vector<uint32_t> head; std::vector<uint16_t> lods, in, out, joints; std::vector<float> val;
    for (uint16_t g = 0; g < r->getJointGroupCount(); ++g) {
        const auto l = r->getJointGroupLODs(g); const auto i = r->getJointGroupInputIndices(g); const auto o = r->getJointGroupOutputIndices(g); const auto v = r->getJointGroupValues(g);
        for (uint32_t x : { uint32_t(l[0]), uint32_t(i.size()), uint32_t(o.size()), uint32_t(v.size()) }) head.push_back(x);
        in.insert(in.end(), i.begin(), i.end()); out.insert(out.end(), o.begin(), o.end()); val.insert(val.end(), v.begin(), v.end());
    }
    vec("group.head", head); vec("group.in", in); vec("group.out", out); vec("group.value", val);
    const int nj = r->getJointCount(); std::vector<uint16_t> parent, rep; std::vector<float> t, q;
    for (int j = 0; j < nj; ++j) {
        parent.push_back(r->getJointParentIndex(j)); const auto a = r->getNeutralJointTranslation(j), b = r->getNeutralJointRotation(j);
        t.insert(t.end(), { a.x, a.y, a.z }); q.insert(q.end(), { b.x, b.y, b.z });
        rep.push_back(uint16_t(r->getJointTranslationRepresentation(j))); rep.push_back(uint16_t(r->getJointRotationRepresentation(j))); rep.push_back(uint16_t(r->getJointScaleRepresentation(j)));
    }
    std::vector<uint16_t> ri, ro, rn; std::vector<float> rw, rs, rv;   // the solver of the neck's correctives
    if (r->getRBFSolverCount()) { view("rbf.in", r->getRBFSolverRawControlIndices(0)); view("rbf.target", r->getRBFSolverRawControlValues(0)); const auto ps = r->getRBFSolverPoseIndices(0);
        for (auto p : ps) { const auto o = r->getRBFPoseOutputControlIndices(p); const auto w = r->getRBFPoseOutputControlWeights(p); rs.push_back(r->getRBFPoseScale(p)); rn.push_back(uint16_t(o.size())); rn.push_back(uint16_t(r->getRBFPoseInputControlIndices(p).size())); ro.insert(ro.end(), o.begin(), o.end()); rw.insert(rw.end(), w.begin(), w.end()); }
        vec("rbf.scale", rs); vec("rbf.count", rn); vec("rbf.out", ro); vec("rbf.weight", rw); rv = { float(int(r->getRBFSolverType(0))), float(int(r->getRBFSolverDistanceMethod(0))), float(int(r->getRBFSolverNormalizeMethod(0))), float(int(r->getRBFSolverFunctionType(0))), float(int(r->getRBFSolverAutomaticRadius(0))), r->getRBFSolverRadius(0), r->getRBFSolverWeightThreshold(0) }; vec("rbf.kind", rv); }
    vec("joint.parent", parent); vec("joint.t", t); vec("joint.r", q); vec("joint.represent", rep);
    for (int m = 0; m < meshes; ++m) {
        const std::string p = "mesh" + std::to_string(m) + "."; const uint32_t n = r->getVertexPositionCount(m);
        std::vector<float> pos; for (uint32_t i = 0; i < n; ++i) { const auto a = r->getVertexPosition(m, i); pos.insert(pos.end(), { a.x, a.y, a.z }); }
        vec(p + "position", pos);
        std::vector<uint32_t> cnt, tri; std::vector<uint16_t> idx; std::vector<float> w;
        for (uint32_t i = 0; i < r->getSkinWeightsCount(m); ++i) { const auto a = r->getSkinWeightsValues(m, i); const auto b = r->getSkinWeightsJointIndices(m, i); cnt.push_back(uint32_t(a.size())); w.insert(w.end(), a.begin(), a.end()); idx.insert(idx.end(), b.begin(), b.end()); }
        vec(p + "skin.count", cnt); vec(p + "skin.joint", idx); vec(p + "skin.weight", w);
        const auto layout = r->getVertexLayoutPositionIndices(m), layoutUv = r->getVertexLayoutTextureCoordinateIndices(m); std::vector<uint32_t> face, faceUv;
        for (uint32_t f = 0; f < r->getFaceCount(m); ++f) { const auto ids = r->getFaceVertexLayoutIndices(m, f); face.push_back(uint32_t(ids.size())); for (auto k : ids) { face.push_back(layout[k]); faceUv.push_back(layoutUv[k]); } }
        vec(p + "faces", face); vec(p + "facesUv", faceUv);
        std::vector<float> uv; for (uint32_t i = 0; i < r->getVertexTextureCoordinateCount(m); ++i) { const auto a = r->getVertexTextureCoordinate(m, i); uv.insert(uv.end(), { a.u, a.v }); } vec(p + "uv", uv);
        std::vector<uint32_t> channel, count, at; std::vector<float> delta;
        for (uint16_t s = 0; s < r->getBlendShapeTargetCount(m); ++s) {
            channel.push_back(r->getBlendShapeChannelIndex(m, s)); const uint32_t k = r->getBlendShapeTargetDeltaCount(m, s); count.push_back(k);
            const auto v = r->getBlendShapeTargetVertexIndices(m, s); at.insert(at.end(), v.begin(), v.end());
            const auto x = r->getBlendShapeTargetDeltaXs(m, s), y = r->getBlendShapeTargetDeltaYs(m, s), z = r->getBlendShapeTargetDeltaZs(m, s);
            for (uint32_t i = 0; i < k; ++i) delta.insert(delta.end(), { x[i], y[i], z[i] });
        }
        vec(p + "shape.channel", channel); vec(p + "shape.count", count); vec(p + "shape.at", at); vec(p + "shape.delta", delta);
    }
    js << "\n }"; const auto axes = r->getCoordinateSystem();
    js << ",\n \"counts\": {\"psd\": " << r->getPSDCount() << ", \"jointRows\": " << r->getJointRowCount() << ", \"jointColumns\": " << r->getJointColumnCount() << ", \"rbfSolvers\": " << r->getRBFSolverCount()
       << ", \"networks\": " << r->getNeuralNetworkCount() << ", \"mlControls\": " << r->getMLControlCount() << ", \"twists\": " << r->getTwistCount() << ", \"swings\": " << r->getSwingCount()
       << ", \"axes\": [" << int(axes.x) << "," << int(axes.y) << "," << int(axes.z) << "], \"rotationUnit\": " << int(r->getRotationUnit()) << ", \"meshes\": " << r->getMeshCount() << "}";
    names("gui", r->getGUIControlCount(), [&](uint16_t i) { return r->getGUIControlName(i); }); names("raw", r->getRawControlCount(), [&](uint16_t i) { return r->getRawControlName(i); });
    names("joint", nj, [&](uint16_t i) { return r->getJointName(i); }); names("shape", r->getBlendShapeChannelCount(), [&](uint16_t i) { return r->getBlendShapeChannelName(i); });
    names("map", r->getAnimatedMapCount(), [&](uint16_t i) { return r->getAnimatedMapName(i); }); names("mesh", meshes, [&](uint16_t i) { return r->getMeshName(i); });
    js << "}\n"; return 0;
}
