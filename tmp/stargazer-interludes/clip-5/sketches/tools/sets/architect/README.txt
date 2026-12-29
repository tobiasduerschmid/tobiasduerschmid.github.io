Stargazer · Clip 5 · The Architects and the flight

Run all commands from clip-5. The Blender camera paths and small companion files are measured from the local film-2 player on 127.0.0.1 port 4795. They contain no viewport captures. They are for inspecting the 3D cut, with source materials adapted to Cycles. The project renderer and the player still evaluate the film's full moving shaders and character rigs.

native camera sources

nice -n 15 node sketches/tools/sets/architect/motion.mjs
sketches/tools/models/blend.sh light sketches/tools/sets/architect/companion.py
sketches/tools/models/blend.sh light sketches/tools/sets/architect/reopen.py 12 14 16

The files ending in -motion.blend expect their held master in the same directory. Open the moving file to edit the camera, cues, light tracks and principal groups. The two held cameras in the master stay intact. On 14, the paths and measured optical distances live on 15 independent wave surfaces. The scene's quiet interval is recorded on those objects. The sky handoff at the end of 16 and the exact changing star fields remain in the project renderer.

additional sets

nice -n 15 node sketches/tools/sets/transfer.mjs 11 --time=100.4 --script=film-2
nice -n 15 node sketches/tools/sets/transfer.mjs 13 --time=125.1 --script=film-2
nice -n 15 node sketches/tools/sets/transfer.mjs 15 --time=152.44 --script=film-2
sketches/tools/models/blend.sh light sketches/tools/sets/architect/build.py 11 13 15

The three earlier shots use a moving camera over a specific pose. Character limbs in 11–16 are held in the native camera studies. For 31 through 34 see the separate notes next to the crossing ships. To verify every set once measured, run

sketches/tools/models/blend.sh light sketches/tools/sets/architect/reopen.py
