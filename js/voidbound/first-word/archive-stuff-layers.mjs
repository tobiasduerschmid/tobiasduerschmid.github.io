// Written by tools/layers.py. WIDE: how many metres a tile is wide. MOST: the steepest slope it can hold. LOST: how much of the slopes, squared, is gone when 2, 4, 8 ... places are seen as one.
export const stuffLayers = {
  'aged':{ size:2048, wide:0.5, most:0.32, lost:[0.0,0.001214,0.002658,0.003399,0.003693,0.00379,0.003871,0.003938,0.003968,0.003974,0.003975] },
  'rubbed':{ size:2048, wide:0.25, most:0.075, lost:[0.0,1.7e-05,6.1e-05,0.000133,0.000196,0.000223,0.000234,0.000245,0.000253,0.000256,0.000256] },
  'plate':{ size:1024, wide:0.3, most:0.018, lost:[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0] },
  'paint':{ size:2048, wide:0.3, most:0.085, lost:[0.0,2.4e-05,8.3e-05,0.000162,0.000225,0.000236,0.000238,0.000239,0.00024,0.000241,0.000241] },
  'edge':{ size:1024, wide:0.096, most:0.6, lost:[0.0,0.000735,0.001755,0.00262,0.003046,0.003206,0.003275,0.003302,0.003326,0.003333] }
};
