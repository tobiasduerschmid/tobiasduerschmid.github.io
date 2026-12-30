// Offline adapter to the installed Epic RigLogic SDK, at its highest-detail LOD.
// Keep the editor, vendor code and source rig out of the playback package.
#include <dna/BinaryStreamReader.h>
#include <riglogic/RigLogic.h>
#include <cstdio>
#include <string>
#include <vector>

static void describe(const dna::Reader& sheet, const rl4::RigLogic& rig) {
    std::printf("%u %u %u\n", sheet.getRawControlCount(), sheet.getJointCount(),
                sheet.getAnimatedMapCount());
    for (int i = 0; i < sheet.getRawControlCount(); ++i)
        std::printf("%s\n", sheet.getRawControlName(i).data());
    for (int i = 0; i < sheet.getJointCount(); ++i)
        std::printf("%s %u\n", sheet.getJointName(i).data(), sheet.getJointParentIndex(i));
    for (int i = 0; i < sheet.getAnimatedMapCount(); ++i)
        std::printf("%s\n", sheet.getAnimatedMapName(i).data());
    const auto rest = rig.getNeutralJointValues();
    std::fwrite(rest.data(), sizeof(float), rest.size(), stdout);
}

static int evaluate(rl4::RigLogic& rig, rl4::RigInstance& pose) {
    std::vector<float> controls(pose.getRawControlCount());
    pose.setLOD(0);
    while (const size_t n = std::fread(controls.data(), sizeof(float), controls.size(), stdin)) {
        if (n != controls.size()) return 3;
        for (size_t i = 0; i < n; ++i) pose.setRawControl(i, controls[i]);
        rig.calculate(&pose);
        const auto frame = pose.getJointOutputs();
        const auto maps = pose.getAnimatedMapOutputs();
        if (std::fwrite(frame.data(), sizeof(float), frame.size(), stdout) != frame.size() ||
            std::fwrite(maps.data(), sizeof(float), maps.size(), stdout) != maps.size())
            return 4;
    }
    return std::ferror(stdin) ? 5 : 0;
}

int main(int argc, char** argv) {
    if (argc != 3) return 2;
    auto* input = dna::FileStream::create(argv[1], trio::AccessMode::Read, trio::OpenMode::Binary);
    auto* sheet = dna::BinaryStreamReader::create(input);
    sheet->read();
    if (!dna::Status::isOk()) {
        std::fprintf(stderr, "Could not read head rig. %s\n", dna::Status::get().message);
        return 1;
    }
    rl4::Configuration config;
    config.rotationType = rl4::RotationType::Quaternions;
    config.floatingPointType = rl4::FloatingPointType::Float;
    auto* rig = rl4::RigLogic::create(sheet,config);
    const std::string mode(argv[2]);
    int status = 0;
    if (mode == "describe") {
        describe(*sheet,*rig);
    } else if (mode == "solve") {
        auto* pose = rl4::RigInstance::create(rig);
        status = evaluate(*rig,*pose);
        rl4::RigInstance::destroy(pose);
    } else status = 2;
    rl4::RigLogic::destroy(rig);
    dna::BinaryStreamReader::destroy(sheet);
    dna::FileStream::destroy(input);
    return status;
}
