// What each of the four feels, moment by moment, whether the picture shows them or not. The reasons stand in
// film/crew-check/notes/performance.md, section 5. A moment: [second of the film, {feeling: strength}, {in, out}?];
// it holds until the next one. Feelings and their faces: crew/feelings.mjs.
export const score={
  sophia:[
    // The last question. She knows the answer and has been waiting all evening.
    [.8,{wonder:.4}],[4.6,{wonder:.75}],[7.0,{wonder:.6,hope:.25}],[8.7,{secret:.55,wonder:.25}],[10.4,{secret:.8}],
    // "Kite and I read the last plates tonight. Yes, they could."
    [12.45,{joy:.26,pride:.35}],[13.55,{joy:.2,hope:.5}],[14.35,{secret:.42,hope:.5},{in:.35}],[15.02,{joy:.95,surprise:.28},{in:.42}],[16.15,{joy:1}],
    [17.2,{joy:.8}],[18.9,{joy:.45,tenderness:.6}],[20.15,{secret:.7,tenderness:.3}],
    // "Then you'll have to meet three friends first."
    [20.95,{secret:.85}],[21.65,{secret:.4,hope:.45}],[22.35,{joy:.62,tenderness:.4}],[23.2,{tenderness:.6,secret:.2}],[23.85,{wonder:.75,joy:.12}],
    [195.8,{tenderness:.5}],[197.6,{tenderness:.8}],[200.6,{joy:.6,tenderness:.6}],
    // The plate has stopped. She knew.
    [520,{concern:.4}],[526.6,{loss:.6,concern:.4}],[529.6,{concern:.7,tenderness:.3}],
    [530.95,{sadness:.45,tenderness:.6}],[532.0,{sadness:.85}],[533.25,{sadness:.45,tenderness:.65}],[535,{loss:.5}],[540.9,{loss:.55,concern:.3}],[547.2,{sadness:.5}],
    [551.6,{tenderness:.5,hope:.3}],[557.5,{tenderness:.45}],[562.3,{tenderness:.75}],[564.8,{thought:.35}],[567.9,{surprise:.45,amusement:.4}],
    // "Do you hear yourselves? You sound like the three at the window."
    [569.1,{surprise:.55,joy:.3}],[569.85,{laugh:.8}],[570.75,{joy:.35,surprise:.45}],[572.05,{laugh:1}],[573.15,{joy:.45,tenderness:.45}],[574.2,{tenderness:.8,joy:.15}],[575.0,{joy:.4,tenderness:.5}],
    [576.3,{surprise:.25,joy:.35}],[577.1,{shy:.52,tenderness:.16}],
    // "I haven't made up my mind yet. What about you, Architect? Your job title doesn't count."
    // The admission costs her a smile. She finds us, then lets the
    // joke emerge and waits with the trace of it still on her face.
    [577.95,{shy:.59,thought:.19},{in:.55,out:.6}],
    [578.87,{shy:.23,tenderness:.61},{in:.58,out:.57}],
    [579.81,{question:.42,tenderness:.29,joy:.33},{in:.55,out:.64}],
    [580.96,{question:.29,secret:.31,joy:.32},{in:.48,out:.66}],
    [581.55,{amusement:.8,tenderness:.19},{in:.58,out:.54}],
    [582.77,{amusement:.36,joy:.63},{in:.56,out:.78}],
    [583.53,{joy:.18,secret:.64,tenderness:.31},{in:.68,out:.61}],
    [584.69,{tenderness:.67,question:.34,amusement:.19},{in:.84,out:.86}],
    [585.67,{tenderness:.62,hope:.34,amusement:.21},{in:.63,out:.7}],
    [586.7,{tenderness:.4,thought:.2}],[589.2,{surprise:.45,wonder:.3}],[591.5,{concern:.35,hope:.3}],[599.9,{amusement:.35}],[601.6,{joy:.4}],[604,{hope:.45}],[606.4,{concern:.35}],
    [612,{hope:.4,concern:.3}],[617.8,{concern:.55}],[621.5,{sadness:.4,concern:.3}],
    // The flowers are open. She works it out.
    [623.7,{surprise:.9}],[625.3,{surprise:.5,wonder:.6}],[629.4,{concern:.5,thought:.4}],[631.7,{thought:.7,concern:.3}],[634.2,{shock:.75}],[636.6,{shock:.55,sadness:.35}],
    // "I was already watching their star back then, every night. And they were still here."
    [638.3,{concern:.6,wonder:.3}],[640.6,{tenderness:.55,sadness:.4}],[642.0,{shock:.75,sadness:.3},{in:.4}],[642.75,{sadness:1}],[645.4,{sadness:.75}],[650.5,{loss:.6,sadness:.3}],
    [657.5,{concern:.5,loss:.3}],[661.8,{sadness:.5}],[667.6,{sadness:.6}],[671.6,{concern:.45,hope:.25}],[676.2,{concern:.5}],[680.2,{sadness:.7,tenderness:.4}],
    // "Then where are they?"
    [681.2,{sadness:.6,question:.45}],[682.4,{concern:.5,question:.7}],[683.35,{sadness:.95,question:.2}],[684.1,{sadness:.85}],
    // The lamp.
    [684.75,{resolve:.4,tenderness:.4}],[686.6,{tenderness:.8}],[689.2,{hope:.5,sadness:.45}],[690.6,{tenderness:.6,sadness:.35}]
  ],
  mara:[
    [.8,{listening:.8}],[4.9,{thought:.45}],[7.1,{thought:.25,question:.35}],[8.6,{question:.75}],
    // "And? Could they?"
    [10.0,{question:1,hope:.2}],[10.75,{question:.6,hope:.5}],[11.2,{question:.75,joy:.3}],[11.85,{joy:.6,hope:.4}],
    [13,{hope:.5}],[15.3,{joy:.8,surprise:.4}],[17.2,{joy:.6}],[19.2,{amusement:.5}],[21,{amusement:.6}],[24.1,{wonder:.5}],
    [195.8,{tenderness:.4}],[200.8,{tenderness:.6}],
    [520,{listening:.6}],[526.4,{shock:.6}],[528.2,{concern:.65}],[531.9,{concern:.5,loss:.3}],[534.2,{thought:.45}],[541.0,{shock:.4,concern:.3}],[547.0,{shock:.6}],[549.6,{concern:.6}],
    // "Maybe their friends really did come home. And then they all left together."
    [551.35,{concern:.45,hope:.4}],[552.3,{hope:1,joy:.25}],[553.7,{thought:.5}],[554.4,{surprise:.45,joy:.45}],[555.4,{joy:.7,hope:.45}],[556.45,{hope:.7,question:.45}],
    [558.6,{concern:.35}],[562.6,{tenderness:.5}],[564.4,{concern:.45}],[568.3,{concern:.4,question:.3}],[570.4,{surprise:.5,amusement:.3}],[572.3,{amusement:.6}],[573.6,{joy:.75}],
    // "And which one are you?"
    [575.0,{amusement:.95}],[576.75,{amusement:.8,joy:.45,question:.3}],[579.2,{joy:.6}],[581.0,{amusement:.6}],[583.4,{joy:.6,amusement:.2}],[586.4,{listening:.6}],[588.9,{surprise:.45}],[590.7,{question:.5,resolve:.3}],
    // "If Kite's map is right, it's in the sea we took our first samples from. Give me an hour."
    [592.8,{thought:.55}],[593.9,{thought:.9}],[596.5,{thought:.6,question:.3}],[597.55,{surprise:.4,joy:.45}],[599.0,{resolve:.55,amusement:.35}],[599.75,{amusement:.85,resolve:.3}],
    [601.2,{joy:.45}],[604,{listening:.6}],[606,{resolve:.4}],[612,{thought:.6}],[616.8,{relief:.4}],[618.5,{shock:.5,concern:.4}],[620.8,{sadness:.5}],
    [624,{surprise:.6}],[628.6,{disbelief:.5,question:.3}],[632.6,{thought:.4,concern:.3}],[635.6,{concern:.6}],[643.6,{sadness:.6}],[648,{loss:.6}],
    // The report.
    [656.6,{weary:.9}],[658.2,{weary:.6,pride:.35}],[659.7,{weary:.7,hope:.25}],[661.35,{concern:.95,weary:.2}],[662.5,{resolve:.65,thought:.35}],[663.4,{question:.45,concern:.4}],[664.9,{thought:.45,concern:.3}],[666.2,{sadness:.75}],[667.4,{sadness:1,tenderness:.25}],
    [669.3,{sadness:.8,tenderness:.3}],[672,{loss:.6}],[676.4,{concern:.4}],[680.4,{sadness:.6}],[684.4,{loss:.5}],[687.0,{question:.35,loss:.3}],[688.2,{tenderness:.75}],[690.6,{tenderness:.6,sadness:.3}]
  ],
  malik:[
    [.8,{wonder:.35}],[6.2,{wonder:.65}],[8.4,{question:.45,wonder:.35}],[10.4,{listening:.7}],[13.3,{thought:.4}],[15.2,{surprise:.6}],
    // "They built a universe?"
    [16.1,{surprise:.95,shock:.15}],[16.75,{disbelief:.9,surprise:.2}],[17.35,{surprise:.85,joy:.3}],[17.8,{joy:.85,surprise:.35,disbelief:.25},{in:.35}],
    [18.9,{joy:.6,wonder:.3}],[20.6,{hope:.6}],[23.2,{hope:.5,joy:.25}],[24.0,{wonder:.6}],
    // "So paradise is real… It's just another universe."
    [195.6,{wonder:.6,sadness:.25}],[197.3,{hope:.8,sadness:.35}],[198.4,{sadness:.6,hope:.55}],[199.55,{hope:.75,tenderness:.4}],[200.3,{joy:.85,hope:.55}],[201.6,{joy:.9,tenderness:.4}],
    // Torn out of it.
    [520,{hope:.5}],[525.9,{shock:.85}],[528.35,{shock:.6,concern:.5}],[529.15,{concern:.95}],[529.95,{concern:.6,hope:.55}],[531.2,{concern:.7,loss:.3}],[532.5,{loss:.75}],[541.1,{loss:.5,concern:.4}],[546.9,{shock:.85}],
    // "That's all? We just missed them."
    [547.75,{shock:1}],[548.75,{shock:.45,sadness:.5}],[549.5,{sadness:.95}],[550.75,{sadness:1}],
    [552.8,{sadness:.6,hope:.3}],[555.6,{hope:.55}],
    // "Or they followed the Architects. They knew it was safe in there. I'd have gone, too."
    [556.9,{thought:.35,hope:.35}],[557.9,{wonder:.75,hope:.3}],[559.1,{hope:.5}],[559.75,{resolve:.75,concern:.35}],[561.3,{sadness:.3,tenderness:.5}],[562.15,{joy:.5,hope:.6}],[563.1,{tenderness:1,joy:.25}],
    [564.3,{listening:.5}],[566.6,{concern:.55}],[570.6,{question:.4}],[572.4,{surprise:.45}],[574.0,{joy:.7}],[576.6,{amusement:.6}],[580.2,{joy:.5}],[583.6,{joy:.65}],
    [587,{listening:.6}],[589.3,{question:.4,hope:.4}],[594.5,{hope:.55}],[599.6,{joy:.4}],
    // "The antenna's working again, Captain. Shall I send this home?"
    [600.5,{joy:.9}],[602.6,{joy:.5,hope:.5}],[603.55,{hope:1,joy:.25}],[605.3,{hope:.5}],[606.0,{loss:.45}],[607.6,{resolve:.35}],
    [611.4,{thought:.6}],[613.7,{relief:.7}],[616.6,{hope:.4}],[618.9,{concern:.6}],[621.2,{sadness:.5}],[624,{surprise:.6}],[629,{concern:.4}],[634.6,{shock:.5}],[643.6,{sadness:.6}],[648,{weary:.6,sadness:.4}],[651.4,{sadness:.75}],
    [657.5,{hope:.5}],[661.9,{concern:.4,hope:.35}],[665.2,{concern:.6}],[667.0,{shock:.6}],
    // "Then they didn't follow them."
    [668.0,{loss:.8,shock:.25}],[669.2,{sadness:.95}],[670.45,{sadness:.75,loss:.45}],
    [673,{loss:.6}],[676.3,{concern:.4,loss:.3}],[680.5,{sadness:.65}],[685,{sadness:.5}],[688.0,{tenderness:.65}],[690.4,{hope:.35,tenderness:.6}]
  ],
  captain:[
    [.8,{listening:.8}],[5.0,{thought:.45}],[7.5,{tenderness:.55}],[9.2,{tenderness:.8}],[13.0,{tenderness:.7,pride:.3}],[15.7,{joy:.5,tenderness:.4}],[17.6,{amusement:.6,joy:.45}],
    // "From the beginning, Sophia."
    [18.55,{tenderness:.8,joy:.2}],[19.75,{tenderness:.8,joy:.38}],[21.4,{joy:.4}],[24.2,{wonder:.4}],
    [195.8,{thought:.3}],[200.6,{tenderness:.5}],
    [520,{listening:.6}],[526.0,{thought:.55,shock:.3}],[531.6,{concern:.5}],[534.2,{thought:.75}],[541.2,{thought:.5,concern:.4}],
    // "How long ago was that?"
    [542.0,{thought:.6,question:.35}],[542.85,{question:.8,concern:.35}],[544.3,{concern:.5,resolve:.3}],[547.2,{concern:.65}],
    [552.2,{thought:.4}],[556.2,{tenderness:.4}],[559.8,{thought:.4,tenderness:.3}],[562.6,{tenderness:.5}],
    // "Or it was something else. We never even saw what those lights were."
    [563.45,{thought:.7}],[564.5,{question:.75}],[565.35,{thought:.85}],[566.45,{concern:.75}],[567.85,{question:.7,concern:.4}],[569.0,{concern:.5}],
    [571.3,{question:.4}],[572.8,{amusement:.65}],[574.6,{joy:.55}],[577.6,{tenderness:.6}],[583.4,{amusement:.6}],
    // "If they left on purpose, they'd have packed. Mara, can we get a probe down to that city?"
    [585.6,{tenderness:.5}],[586.8,{thought:.85}],[588.35,{question:.45,pride:.5}],[589.15,{pride:.9,question:.3}],[590.15,{tenderness:.6,question:.4}],[591.4,{resolve:.4,question:.5,pride:.2}],[593.2,{question:.6}],
    [595,{listening:.7}],[597.9,{question:.4}],[600.0,{pride:.6}],[601.6,{tenderness:.6}],[604.0,{concern:.4,tenderness:.3}],
    // "Not yet. First I'd like to know how it ends."
    [604.95,{tenderness:.9,hope:.35}],[606.4,{thought:.6,tenderness:.25}],[607.7,{concern:.5,question:.45}],[608.7,{question:.7,wonder:.35}],
    [612,{thought:.6}],[616.4,{thought:.4}],[618.8,{concern:.7}],
    // "Then they didn't pack."
    [620.1,{concern:.95}],[621.2,{sadness:.95}],
    [624.4,{question:.5}],[628.8,{thought:.6}],[634.6,{concern:.7}],[639,{tenderness:.6,concern:.4}],[643.6,{sadness:.6,tenderness:.4}],[652.6,{tenderness:.6,sadness:.3}],
    [657.6,{listening:.6}],[661.6,{concern:.6}],[667.3,{sadness:.5}],
    // "Kite, do the plates say anything about them leaving?"
    [670.6,{tenderness:.5,sadness:.4}],[671.5,{resolve:.7}],[672.6,{question:.75,hope:.3}],[674.4,{hope:.75,concern:.5}],
    [677,{concern:.6}],[680.6,{sadness:.6}],[683.8,{concern:.4,tenderness:.4}],[686.4,{tenderness:.9}],[689.6,{tenderness:.8,pride:.3}]
  ]
};

// Where a throat goes dry: seconds at which the swallow starts, always in a rest.
export const swallows={sophia:[531.72,644.62],mara:[662.55],malik:[198.75,530.2,550.98],captain:[622.0]};
