// rig_export <in.dna> <out folder> [meshes=9]: everything of a MetaHuman DNA a player needs, as plain arrays.
// One file per array, little endian, no header; <out>/rig.json names each with type and shape, and holds names and per-mesh, per-group indexes.
// Meshes 0 … meshes-1 (the top level of detail). Formats: film/metahuman/export/INDEX.md, "rig/data".
#include <dna/BinaryStreamReader.h>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>
#include <sys/stat.h>
using std::string; using std::vector; typedef std::uint16_t u16; typedef std::uint32_t u32;
static string out; static std::ofstream js; static bool first = true;
template<class T> const char* type(); template<> const char* type<float>() { return "float32"; } template<> const char* type<u16>() { return "uint16"; } template<> const char* type<u32>() { return "uint32"; }
template<class T> void put(const string& name, const T* data, size_t n, const string& shape) {
    std::ofstream f(out + "/" + name + "." + type<T>(), std::ios::binary); f.write(reinterpret_cast<const char*>(data), n*sizeof(T));
    js << (first ? "\n  " : ",\n  ") << "\"" << name << "\": {\"type\": \"" << type<T>() << "\", \"shape\": [" << shape << "]}"; first = false;
}
template<class T> void put(const string& name, const vector<T>& v, string shape = "") { put(name, v.data(), v.size(), shape.empty() ? std::to_string(v.size()) : shape); }
template<class V> void view(const string& name, V v, string shape = "") { put(name, v.data(), v.size(), shape.empty() ? std::to_string(v.size()) : shape); }
template<class V, class T> void add(vector<T>& to, V v) { to.insert(to.end(), v.begin(), v.end()); }
template<class F> string names(int n, F f) { string s = "["; for (int i = 0; i < n; ++i) s += string(i ? ", " : "") + "\"" + f(i).c_str() + "\""; return s + "]"; }
template<class V> string list(V v) { string s = "["; for (size_t i = 0; i < v.size(); ++i) s += (i ? ", " : "") + std::to_string(v[i]); return s + "]"; }
int main(int argc, char** argv) {
    if (argc < 3) { std::cerr << "rig_export in.dna folder [meshes]\n"; return 2; }
    auto stream = pma::makeScoped<dna::FileStream>(argv[1], trio::AccessMode::Read, trio::OpenMode::Binary);
    auto r = pma::makeScoped<dna::BinaryStreamReader>(stream.get(), dna::DataLayer::All); r->read();
    if (!dna::Status::isOk()) { std::cerr << dna::Status::get().message << "\n"; return 1; }
    out = argv[2]; mkdir(out.c_str(), 0755); const int meshes = argc > 3 ? std::stoi(argv[3]) : 9; js.open(out + "/rig.json");
    const u16 J = r->getJointCount(), L = r->getLODCount(); const auto axes = r->getCoordinateSystem();
    js << "{\"name\": \"" << r->getName().c_str() << "\", \"lods\": " << L << ",\n \"axes\": [" << int(axes.x) << ", " << int(axes.y) << ", " << int(axes.z) << "], \"rotation_unit\": " << int(r->getRotationUnit())
       << ", \"translation_unit\": " << int(r->getTranslationUnit()) << ", \"rotation_sequence\": " << int(r->getRotationSequence()) << ", \"rotation_sign\": [" << int(r->getRotationSign().x) << ", " << int(r->getRotationSign().y) << ", " << int(r->getRotationSign().z) << "]"
       << ",\n \"counts\": {\"gui\": " << r->getGUIControlCount() << ", \"raw\": " << r->getRawControlCount() << ", \"psd\": " << r->getPSDCount() << ", \"ml_controls\": " << r->getMLControlCount() << ", \"neural_networks\": " << r->getNeuralNetworkCount()
       << ", \"rbf_poses\": " << r->getRBFPoseCount() << ", \"rbf_solvers\": " << r->getRBFSolverCount() << ", \"twists\": " << r->getTwistCount() << ", \"swings\": " << r->getSwingCount() << ", \"joints\": " << J << ", \"joint_rows\": " << r->getJointRowCount() << ", \"joint_columns\": " << r->getJointColumnCount()
       << ", \"blend_shapes\": " << r->getBlendShapeChannelCount() << ", \"animated_maps\": " << r->getAnimatedMapCount() << ", \"meshes\": " << r->getMeshCount() << "},\n";
    js << " \"gui_controls\": " << names(r->getGUIControlCount(), [&](int i) { return r->getGUIControlName(i); }) << ",\n \"raw_controls\": " << names(r->getRawControlCount(), [&](int i) { return r->getRawControlName(i); })
       << ",\n \"joints\": " << names(J, [&](int i) { return r->getJointName(i); }) << ",\n \"blend_shapes\": " << names(r->getBlendShapeChannelCount(), [&](int i) { return r->getBlendShapeChannelName(i); })
       << ",\n \"animated_maps\": " << names(r->getAnimatedMapCount(), [&](int i) { return r->getAnimatedMapName(i); });
    js << ",\n \"blend_shape_lods\": " << list(r->getBlendShapeChannelLODs()) << ", \"animated_map_lods\": " << list(r->getAnimatedMapLODs()) << ",\n \"joint_groups\": [";
    // Joint groups: dense blocks. rows = output attributes (9 per joint: translation xyz, rotation xyz, scale xyz), columns = inputs (raw controls, then the products).
    vector<u16> gi, go, gj; vector<float> gv; size_t zero = 0;
    for (int g = 0; g < r->getJointGroupCount(); ++g) {
        const auto in = r->getJointGroupInputIndices(g), ou = r->getJointGroupOutputIndices(g); const auto v = r->getJointGroupValues(g);
        js << (g ? ",\n  " : "\n  ") << "{\"columns\": " << in.size() << ", \"rows\": " << ou.size() << ", \"inputs_at\": " << gi.size() << ", \"outputs_at\": " << go.size() << ", \"values_at\": " << gv.size() << ", \"rows_per_lod\": " << list(r->getJointGroupLODs(g)) << ", \"joints\": " << list(r->getJointGroupJointIndices(g)) << "}";
        add(gi, in); add(go, ou); add(gv, v); for (float x : v) zero += x == 0;
    }
    js << "],\n \"rbf_pose_controls\": " << names(r->getRBFPoseControlCount(), [&](int i) { return r->getRBFPoseControlName(i); }) << ",\n \"rbf_solvers\": [";
    auto nums = [](auto v) { string s = "["; char b[40]; for (size_t i = 0; i < v.size(); ++i) { snprintf(b, 40, "%s%.9g", i ? ", " : "", double(v[i])); s += b; } return s + "]"; };
    for (int k = 0; k < r->getRBFSolverCount(); ++k) {
        js << (k ? ",\n  " : "\n  ") << "{\"name\": \"" << r->getRBFSolverName(k).c_str() << "\", \"raw_controls\": " << list(r->getRBFSolverRawControlIndices(k)) << ", \"poses\": " << list(r->getRBFSolverPoseIndices(k)) << ", \"pose_values\": " << nums(r->getRBFSolverRawControlValues(k))
           << ", \"type\": " << int(r->getRBFSolverType(k)) << ", \"radius\": " << r->getRBFSolverRadius(k) << ", \"automatic_radius\": " << int(r->getRBFSolverAutomaticRadius(k)) << ", \"weight_threshold\": " << r->getRBFSolverWeightThreshold(k) << ", \"distance_method\": " << int(r->getRBFSolverDistanceMethod(k))
           << ", \"normalize_method\": " << int(r->getRBFSolverNormalizeMethod(k)) << ", \"function\": " << int(r->getRBFSolverFunctionType(k)) << ", \"twist_axis\": " << int(r->getRBFSolverTwistAxis(k)) << "}";
    }
    js << "],\n \"rbf_poses\": [";
    for (int k = 0; k < r->getRBFPoseCount(); ++k) js << (k ? ",\n  " : "\n  ") << "{\"name\": \"" << r->getRBFPoseName(k).c_str() << "\", \"scale\": " << r->getRBFPoseScale(k) << ", \"input_controls\": " << list(r->getRBFPoseInputControlIndices(k)) << ", \"output_controls\": " << list(r->getRBFPoseOutputControlIndices(k)) << ", \"output_weights\": " << nums(r->getRBFPoseOutputControlWeights(k)) << ", \"joint_outputs\": " << list(r->getRBFPoseJointOutputIndices(k)) << "}";
    js << "],\n \"zero_joint_values\": " << zero << ",\n \"mesh\": [";
    for (int m = 0; m < meshes; ++m) js << (m ? ",\n  " : "\n  ") << "{\"name\": \"" << r->getMeshName(m).c_str() << "\", \"points\": " << r->getVertexPositionCount(m) << ", \"faces\": " << r->getFaceCount(m) << ", \"targets\": " << r->getBlendShapeTargetCount(m) << ", \"max_influences\": " << r->getMaximumInfluencePerVertex(m) << "}";
    js << "],\n \"arrays\": {";
    view("gui_to_raw.input", r->getGUIToRawInputIndices()); view("gui_to_raw.output", r->getGUIToRawOutputIndices()); view("gui_to_raw.from", r->getGUIToRawFromValues()); view("gui_to_raw.to", r->getGUIToRawToValues()); view("gui_to_raw.slope", r->getGUIToRawSlopeValues()); view("gui_to_raw.cut", r->getGUIToRawCutValues());
    view("psd.row", r->getPSDRowIndices()); view("psd.column", r->getPSDColumnIndices()); view("psd.value", r->getPSDValues());
    put("joint_groups.inputs", gi); put("joint_groups.outputs", go); put("joint_groups.values", gv);
    view("blend_shape_channels.input", r->getBlendShapeChannelInputIndices()); view("blend_shape_channels.output", r->getBlendShapeChannelOutputIndices());
    view("animated_maps.input", r->getAnimatedMapInputIndices()); view("animated_maps.output", r->getAnimatedMapOutputIndices()); view("animated_maps.from", r->getAnimatedMapFromValues()); view("animated_maps.to", r->getAnimatedMapToValues()); view("animated_maps.slope", r->getAnimatedMapSlopeValues()); view("animated_maps.cut", r->getAnimatedMapCutValues());
    vector<u16> parent(J); vector<float> t, ro; for (int j = 0; j < J; ++j) { parent[j] = r->getJointParentIndex(j); const auto a = r->getNeutralJointTranslation(j), b = r->getNeutralJointRotation(j); for (float x : {a.x, a.y, a.z}) t.push_back(x); for (float x : {b.x, b.y, b.z}) ro.push_back(x); }
    const string j3 = std::to_string(J) + ", 3"; put("joints.parent", parent); put("joints.translation", t, j3); put("joints.rotation", ro, j3);
    for (int m = 0; m < meshes; ++m) {
        const string p = string(r->getMeshName(m).c_str()) + "."; const u32 n = r->getVertexPositionCount(m); vector<float> x; for (u32 i = 0; i < n; ++i) { const auto q = r->getVertexPosition(m, i); for (float a : {q.x, q.y, q.z}) x.push_back(a); }
        put(p + "position", x, std::to_string(n) + ", 3"); x.clear(); for (u32 i = 0; i < r->getVertexTextureCoordinateCount(m); ++i) { const auto q = r->getVertexTextureCoordinate(m, i); x.push_back(q.u); x.push_back(q.v); } put(p + "uv", x, std::to_string(x.size()/2) + ", 2");
        x.clear(); for (u32 i = 0; i < r->getVertexNormalCount(m); ++i) { const auto q = r->getVertexNormal(m, i); for (float a : {q.x, q.y, q.z}) x.push_back(a); } put(p + "normal", x, std::to_string(x.size()/3) + ", 3");
        const auto lp = r->getVertexLayoutPositionIndices(m), lu = r->getVertexLayoutTextureCoordinateIndices(m), ln = r->getVertexLayoutNormalIndices(m); vector<u32> at{0}, corner;
        for (u32 f = 0; f < r->getFaceCount(m); ++f) { for (u32 id : r->getFaceVertexLayoutIndices(m, f)) { corner.push_back(lp[id]); corner.push_back(lu[id]); corner.push_back(ln[id]); } at.push_back(u32(corner.size()/3)); }
        put(p + "face_at", at); put(p + "corner", corner, std::to_string(corner.size()/3) + ", 3");
        vector<u32> wa{0}; vector<u16> wj; vector<float> wv; for (u32 i = 0; i < r->getSkinWeightsCount(m); ++i) { add(wv, r->getSkinWeightsValues(m, i)); add(wj, r->getSkinWeightsJointIndices(m, i)); wa.push_back(u32(wj.size())); } put(p + "skin_at", wa); put(p + "skin_joint", wj); put(p + "skin_weight", wv);
        const int T = r->getBlendShapeTargetCount(m); if (!T) continue;
        vector<u16> ch; vector<u32> ta{0}, tv; vector<float> td; for (int k = 0; k < T; ++k) { ch.push_back(r->getBlendShapeChannelIndex(m, k)); const auto a = r->getBlendShapeTargetDeltaXs(m, k), b = r->getBlendShapeTargetDeltaYs(m, k), c = r->getBlendShapeTargetDeltaZs(m, k); add(tv, r->getBlendShapeTargetVertexIndices(m, k)); for (size_t i = 0; i < a.size(); ++i) { td.push_back(a[i]); td.push_back(b[i]); td.push_back(c[i]); } ta.push_back(u32(tv.size())); }
        put(p + "target_channel", ch); put(p + "target_at", ta); put(p + "target_point", tv); put(p + "target_delta", td, std::to_string(td.size()/3) + ", 3");
    }
    js << "}}\n"; std::cout << "written " << out << "\n"; return 0;
}
