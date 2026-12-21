// Squares in the neutral camera, in the same units as the eyelids and lips.
// The two wide shots use the 920px character region at the right of the plate.
const squares = {
  engineer:[80,-4,536], captain:[82,-6,520], pilot:[130,-6,504],
  hana:[99,-6,512], signal:[134,-14,552], blackout:[166,-4,404],
};
const columns=3;
const rows=Math.ceil(Object.keys(squares).length/columns);
const views=Object.fromEntries(Object.entries(squares).map(([view,area],i)=>[view,{
  area, tile:[i%columns/columns,Math.floor(i/columns)/rows,1/columns,1/rows],
}]));

export const features = {
  views, columns, rows, width:columns*1024,
  url:new URL('../../assets/voidbound/facial-features.webp',import.meta.url).href,
  compactURL:new URL('../../assets/voidbound/facial-features-small.webp',import.meta.url).href,
};
