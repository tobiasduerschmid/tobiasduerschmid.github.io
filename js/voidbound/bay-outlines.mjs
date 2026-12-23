// What stands where in the painted engine bay, in pixels of the 1672 x 941
// picture. The view outside is drawn behind the glass. Smoke and sparks stay
// behind what is near: two monitors with their hoses, and the console with a lamp.
export const bayOutlines = {
  glass: `M158.4 9 L176 4 L211 4 L436 113 L463 184 L375 449 L150 470 L150 505 L45 487 L37.4 481 L98.4 108.6
    L127.6 61 Z`,
  near: `M143 482 L147 474 L160 458 L405 446 L423 461 L489 622 L490 650 L475 667 L455 668 L470 690
    L470 702 L94 702 L107 694 L116 688 L140 660 L147 650 L146 643 L152 636 L159 633 L179 613 L168 589
    L174 580 L172 550 Z
    M162 571 L164 556 L170 549 L174 560 L172 584 L161 592 L152 602 L145 615 L138 631 L134 645 L133 662
    L131 676 L118 684 L118 664 L119 645 L123 632 L128 617 L135 604 L145 591 L155 578 Z
    M487 482 L492 472 L505 456 L811 434 L832 449 L848 490 L863 530 L875 560 L882 580 L889 600
    L897 620 L901 630 L903 638 L901 643 L898 652 L894 657 L886 659 L884 665 L881 671 L866 672 L870 678
    L870 702 L488 702 L496 690 L505 676 L506 660 L509 648 L514 638 L521 632 L531 629 L533 625 L521 597
    L524 588 L519 556 Z
    M510 562 L519 554 L524 572 L523 588 L513 596 L506 606 L501 622 L500 642 L502 660 L506 676 L504 690
    L494 690 L493 676 L489 655 L488 635 L490 620 L495 605 L502 593 L511 583 L510 576 Z
    M905 673 L915 673 L918 676 L918 688 L902 688 L902 676 Z
    M0 668 L98 666 L140 688 L480 688 L620 692 L760 688 L1672 685 L1672 941 L0 941 Z`,
};

// The upper edge of the right monitor in `near`, from its left to its right end.
export const monitorEdge = [[505,456],[811,434]];
// GLSL. The same edge for a shader whose UNIT is so many pixels wide and high:
// where it begins and ends, and how high it lies at X.
export function monitorShader(unit = [1,1]) {
  const [[left,from],[right,to]] = monitorEdge.map(point => point.map((v,i) => v/unit[i]));
  return `
const vec2 monitor = vec2(${left.toFixed(2)},${right.toFixed(2)});
float edgeAt(float x) { return ${from.toFixed(2)}+${((to-from)/(right-left)).toFixed(5)}*(x-monitor.x); }`;
}
