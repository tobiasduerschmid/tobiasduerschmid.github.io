// dna_mesh <in.dna> <out prefix> [mesh index = 0]: writes one mesh of a MetaHuman DNA as plain arrays.
//   <prefix>.json   counts, mesh name, axes, unit
//   <prefix>.pos    float32 x,y,z per vertex (DNA space, centimetres)
//   <prefix>.uv     float32 u,v per texture coordinate
//   <prefix>.faces  uint32: per face: n, then n × (position index, uv index)
#include <dna/BinaryStreamReader.h>
#include <fstream>
#include <iostream>
#include <string>
#include <vector>
int main(int argc, char** argv) {
    if (argc < 3) { std::cerr << "dna_mesh in.dna prefix [mesh]\n"; return 2; }
    auto stream = pma::makeScoped<dna::FileStream>(argv[1], trio::AccessMode::Read, trio::OpenMode::Binary);
    auto reader = pma::makeScoped<dna::BinaryStreamReader>(stream.get(), dna::DataLayer::Geometry);
    reader->read();
    if (!dna::Status::isOk()) { std::cerr << dna::Status::get().message << "\n"; return 1; }
    const std::uint16_t mesh = argc > 3 ? std::uint16_t(std::stoi(argv[3])) : 0;
    const std::string prefix = argv[2];
    const auto n = reader->getVertexPositionCount(mesh);
    std::ofstream pos(prefix + ".pos", std::ios::binary), uv(prefix + ".uv", std::ios::binary), faces(prefix + ".faces", std::ios::binary);
    for (std::uint32_t i = 0; i < n; ++i) { const auto p = reader->getVertexPosition(mesh, i); pos.write(reinterpret_cast<const char*>(&p), 12); }
    const auto nuv = reader->getVertexTextureCoordinateCount(mesh);
    for (std::uint32_t i = 0; i < nuv; ++i) { const auto t = reader->getVertexTextureCoordinate(mesh, i); uv.write(reinterpret_cast<const char*>(&t), 8); }
    const auto layoutPos = reader->getVertexLayoutPositionIndices(mesh);
    const auto layoutUv = reader->getVertexLayoutTextureCoordinateIndices(mesh);
    const auto nf = reader->getFaceCount(mesh);
    for (std::uint32_t f = 0; f < nf; ++f) {
        const auto ids = reader->getFaceVertexLayoutIndices(mesh, f);
        const std::uint32_t k = std::uint32_t(ids.size());
        faces.write(reinterpret_cast<const char*>(&k), 4);
        for (auto id : ids) { std::uint32_t a = layoutPos[id], b = layoutUv[id]; faces.write(reinterpret_cast<const char*>(&a), 4); faces.write(reinterpret_cast<const char*>(&b), 4); }
    }
    const auto axes = reader->getCoordinateSystem();
    std::ofstream js(prefix + ".json");
    js << "{\"mesh\": " << mesh << ", \"name\": \"" << reader->getMeshName(mesh).c_str() << "\", \"meshes\": " << reader->getMeshCount()
       << ", \"vertices\": " << n << ", \"uvs\": " << nuv << ", \"faces\": " << nf
       << ", \"axes\": [" << int(axes.x) << "," << int(axes.y) << "," << int(axes.z) << "], \"unit_cm\": " << (reader->getTranslationUnit() == dna::TranslationUnit::cm ? "true" : "false") << "}\n";
    std::cout << reader->getMeshName(mesh).c_str() << " " << n << " vertices " << nf << " faces\n";
    return 0;
}
