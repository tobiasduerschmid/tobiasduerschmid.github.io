// rig_truth <in.dna> <controls.float32> <n> <out prefix> [gui]: Epic's own evaluator (RigLogic, the engine's source) on n rows of raw control values (or, with "gui", of artist-facing values).
// Writes <prefix>.raw (what went in, or what the gui values became), .psd, .joints (n × joints × 10: translation change cm, rotation change as quaternion x y z w, scale change: what the engine itself uses), .joints_euler (n × joints × 9, degrees), .blend, .maps : float32.
#include <dna/BinaryStreamReader.h>
#include <riglogic/RigLogic.h>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>
int main(int argc, char** argv) {
    if (argc < 5) { std::cerr << "rig_truth in.dna controls n prefix [gui]\n"; return 2; }
    auto stream = pma::makeScoped<dna::FileStream>(argv[1], trio::AccessMode::Read, trio::OpenMode::Binary);
    auto reader = pma::makeScoped<dna::BinaryStreamReader>(stream.get(), dna::DataLayer::All); reader->read(); if (!dna::Status::isOk()) return 1;
    const int n = std::stoi(argv[3]); const std::string p = argv[4]; const bool gui = argc > 5; const size_t width = gui ? reader->getGUIControlCount() : reader->getRawControlCount();
    std::vector<float> in(n*width); std::ifstream(argv[2], std::ios::binary).read(reinterpret_cast<char*>(in.data()), in.size()*4);
    // Neck and head: raw controls that hold the joints' turn as quaternions; at rest qw is 1 (the engine reads them from the pose, not from the face board).
    std::vector<char> rest; for (int k = 0; k < reader->getRawControlCount(); ++k) { const std::string name = reader->getRawControlName(k).c_str(); rest.push_back(name.size() > 3 && name.substr(name.size() - 3) == ".qw"); }
    rl4::Configuration q; q.floatingPointType = rl4::FloatingPointType::Float; q.rotationType = rl4::RotationType::Quaternions; rl4::Configuration e = q; e.rotationType = rl4::RotationType::EulerAngles;
    auto file = [&](const char* k) { return std::ofstream(p + k, std::ios::binary); }; auto w = [](std::ofstream& f, auto v) { f.write(reinterpret_cast<const char*>(v.data()), v.size()*4); };
    auto raw = file(".raw"), psd = file(".psd"), jo = file(".joints"), je = file(".joints_euler"), bl = file(".blend"), am = file(".maps"), ne = file(".neutral");
    for (int pass = 0; pass < 2; ++pass) {
        auto rig = rl4::RigLogic::create(reader.get(), pass ? e : q); auto s = rl4::RigInstance::create(rig); s->setLOD(0); if (!pass) w(ne, rig->getNeutralJointValues());
        for (int i = 0; i < n; ++i) {
            if (gui) { for (size_t k = 0; k < width; ++k) s->setGUIControl(k, in[i*width + k]); rig->mapGUIToRawControls(s); for (size_t k = 0; k < rest.size(); ++k) if (rest[k]) s->setRawControl(k, 1.f); } else for (size_t k = 0; k < width; ++k) s->setRawControl(k, in[i*width + k]);
            rig->calculate(s);
            if (pass) { w(je, s->getJointOutputs()); continue; }
            const auto& c = *s; w(raw, c.getRawControlValues()); w(psd, c.getPSDControlValues()); w(jo, c.getJointOutputs()); w(bl, c.getBlendShapeOutputs()); w(am, c.getAnimatedMapOutputs());
        }
        if (!pass) std::cout << "raw " << s->getRawControlCount() << " psd " << s->getPSDControlCount() << " ml " << s->getMLControlCount() << " rbf " << s->getRBFControlCount() << " joints out " << s->getJointOutputs().size() << " blend " << s->getBlendShapeOutputs().size() << " maps " << s->getAnimatedMapOutputs().size() << "\n";
        rl4::RigInstance::destroy(s); rl4::RigLogic::destroy(rig);
    }
    return 0;
}
