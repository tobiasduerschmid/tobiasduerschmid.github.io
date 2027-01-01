// dna_info <in.dna> <out.json>: what a MetaHuman DNA holds, and its joints as plain numbers.
// JSON: counts (meshes, joints, raw controls, blend shape channels, LODs), per mesh name / vertices / blend shape targets,
// joints: name, parent index, neutral translation (cm) and rotation (degrees) local to the parent, in DNA space (x left, y up, z front).
#include <dna/BinaryStreamReader.h>
#include <fstream>
#include <iostream>
int main(int argc, char** argv) {
    if (argc < 3) { std::cerr << "dna_info in.dna out.json\n"; return 2; }
    auto stream = pma::makeScoped<dna::FileStream>(argv[1], trio::AccessMode::Read, trio::OpenMode::Binary);
    auto reader = pma::makeScoped<dna::BinaryStreamReader>(stream.get(), dna::DataLayer::All);
    reader->read();
    if (!dna::Status::isOk()) { std::cerr << dna::Status::get().message << "\n"; return 1; }
    std::ofstream js(argv[2]);
    js << "{\"name\": \"" << reader->getName().c_str() << "\", \"lods\": " << reader->getLODCount() << ", \"meshes\": " << reader->getMeshCount()
       << ", \"joints\": " << reader->getJointCount() << ", \"raw_controls\": " << reader->getRawControlCount()
       << ", \"blend_shape_channels\": " << reader->getBlendShapeChannelCount() << ", \"animated_maps\": " << reader->getAnimatedMapCount() << ",\n \"mesh\": [";
    for (std::uint16_t m = 0; m < reader->getMeshCount(); ++m)
        js << (m ? ", " : "") << "{\"name\": \"" << reader->getMeshName(m).c_str() << "\", \"vertices\": " << reader->getVertexPositionCount(m)
           << ", \"blend_shape_targets\": " << reader->getBlendShapeTargetCount(m) << ", \"skin_weights\": " << reader->getSkinWeightsCount(m) << "}";
    js << "],\n \"joint\": [";
    for (std::uint16_t j = 0; j < reader->getJointCount(); ++j) {
        const auto t = reader->getNeutralJointTranslation(j); const auto r = reader->getNeutralJointRotation(j);
        js << (j ? ",\n  " : "\n  ") << "{\"name\": \"" << reader->getJointName(j).c_str() << "\", \"parent\": " << reader->getJointParentIndex(j)
           << ", \"t\": [" << t.x << "," << t.y << "," << t.z << "], \"r\": [" << r.x << "," << r.y << "," << r.z << "]}";
    }
    js << "]}\n";
    std::cout << reader->getJointCount() << " joints, " << reader->getBlendShapeChannelCount() << " blend shape channels, " << reader->getMeshCount() << " meshes\n";
    return 0;
}
