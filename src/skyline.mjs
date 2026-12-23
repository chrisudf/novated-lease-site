// Original vector artwork, rendered at build time. No image requests or runtime animation.
const towers = (heights, offset, step, colour) => heights.map((h, i) => {
  const x = offset + step * i;
  return `<path fill="${colour}" d="M${x} 181v-${h}h${step - 2}v${h}Z"/>
    <path fill="url(#windows)" d="M${x + 3} 181v-${h - 5}h${step - 9}v${h - 5}Z"/>`;
}).join('');

const wheel = (x, y, scale) => `<g transform="translate(${x} ${y}) scale(${scale} 1)">
  <circle r="37" fill="#080e21"/><circle r="30" fill="#27354c" stroke="#7f95bd" stroke-width="2"/>
  <circle r="25" fill="#0c1731"/>
  ${Array.from({ length: 10 }, (_, i) => `<path transform="rotate(${36 * i})" fill="url(#rim)" d="M-2 1 -9 -27 1 -28 4 -9Z"/>`).join('')}
  <circle r="7" fill="#172b49" stroke="#9aebff" stroke-width="2"/></g>`;

export const skyline = `<svg class="skyline" viewBox="0 0 940 280" aria-hidden="true">
<defs>
  <linearGradient id="sky" x2="0" y2="1">
    <stop stop-color="#142557"/><stop offset=".29" stop-color="#635da7"/><stop offset=".56" stop-color="#fc9287"/><stop offset=".72" stop-color="#ffdda3"/>
  </linearGradient>
  <linearGradient id="road" x2="0" y2="1"><stop stop-color="#2d3666"/><stop offset="1" stop-color="#0c1732"/></linearGradient>
  <linearGradient id="body" x1=".2" y1="0" x2=".25" y2="1">
    <stop stop-color="#f8d9fb"/><stop offset=".36" stop-color="#8294cc"/><stop offset=".46" stop-color="#faf4ff"/>
    <stop offset=".55" stop-color="#84e9ff"/><stop offset=".71" stop-color="#357ab1"/><stop offset=".94" stop-color="#10254d"/><stop offset="1" stop-color="#64d1ff"/>
  </linearGradient>
  <linearGradient id="glass" x2="1" y2=".3"><stop stop-color="#111e42"/><stop offset=".66" stop-color="#223665"/><stop offset="1" stop-color="#6289bf"/></linearGradient>
  <linearGradient id="rim"><stop stop-color="#c7deff"/><stop offset=".63" stop-color="#7596c5"/><stop offset="1" stop-color="#304361"/></linearGradient>
  <pattern id="windows" width="17" height="23" patternUnits="userSpaceOnUse">
    <path fill="#8eb7ff" opacity=".46" d="M0 1h4v2H0zM8 7h3v2H8zM0 15h4v2H0zM8 15h3v2H8z"/>
    <path fill="#ffc49d" opacity=".8" d="M0 7h4v2H0zM8 1h3v2H8z"/>
  </pattern>
</defs>
<path fill="url(#sky)" d="M0 0H940V200H0Z"/>
<circle cx="617" cy="109" r="78" fill="#ffcba4" opacity=".16"/>
<circle cx="617" cy="109" r="65" fill="#ffe4bd"/>
<path fill="#ffe5d4" opacity=".6" d="M223 86 594 79 538 85ZM490 50 778 45 584 50ZM678 66 862 59 831 65Z"/>
<path fill="#c1d8ff" d="M473 29h2v2h-2zM700 22h3v2h-3zM332 51h2v2h-2zM531 16h1v2h-1zM801 36h2v2h-2z"/>
${towers([28,36,46,25,63,67,48,89,86,66,102,61,72,52,46,53,71,41,36,40,70,80,68,92,122,65,79,128,152,92,103,82,64,86,119,81,102], 110, 24, '#555787')}
<path fill="#283869" d="M373 180V51l21-11v140Zm9-138V11h2v31M779 165V69l32-21v117Zm87 0V42h28v123Z"/>
${towers([42,61,37,75,95,54,65,87,66,93,52,61,40,30,49,67,76,57,92,71,119,83,59], 202, 33, '#1b3057')}
<path fill="url(#road)" d="M0 164H940V280H0Z"/>
<path d="M0 167H940M0 178H940" stroke="#8294e2" stroke-width="2"/>
<path fill="#ff8daf" d="M0 191 596 184 591 190 0 196ZM0 204 426 194 429 198 0 212Z"/>
<path fill="#6ce4ff" d="M0 254 354 231 218 246 0 261ZM690 256 940 218V225ZM835 263 940 242V253Z"/>
<path fill="#8588ee" d="M226 280 617 238 474 261 346 280ZM681 280 940 232V235Z"/>
<ellipse cx="543" cy="240" rx="252" ry="17" fill="#070f29"/>
<!-- A fastback in three-quarter view -->
<path fill="#0e1935" d="M330 195 394 156 681 164 774 208 757 232 634 242 358 224Z"/>
<path fill="url(#body)" stroke="#bdeeff" stroke-width="1.5" d="M318 179 325 156 311 151 383 144Q451 96 520 96L572 98Q608 101 667 148L739 165Q766 173 774 192L779 223 756 232 659 239 657 218C654 160 588 159 582 215L580 233 411 220C410 154 349 152 349 214L319 205 313 192Z"/>
<path fill="url(#glass)" d="M400 145Q452 105 492 104L530 105Q572 112 617 153L483 147ZM553 105 574 105Q608 110 657 149L632 152Q583 113 553 105Z"/>
<path fill="#0b1831" d="M491 103 495 149 479 148 483 104ZM394 144 422 122 410 145Z"/>
<path fill="#b4e5ff" opacity=".24" d="M507 108 554 119 492 135ZM564 107 580 108 644 148 616 136Z"/>
<path fill="#5980a8" d="M629 155 666 151 736 167 677 170Z"/>
<path fill="#fcfaff" d="M319 157 612 160 583 165 409 162ZM635 158 668 164 727 169 743 177Z"/>
<path fill="#132748" d="M641 176 692 187 763 182 771 192 693 202 658 194Z"/>
<path fill="#a7fcff" d="M652 181 693 190 759 186 754 192 690 197 663 189Z"/>
<path fill="white" d="M654 181 694 190 757 186 749 189 691 193Z"/>
<path fill="#111e3e" d="M672 218 695 207 763 202 752 222 672 231ZM414 208 572 196 555 213 430 216Z"/>
<path stroke="#5aeaff" stroke-width="3" d="M668 235 759 226 774 219M429 219 575 228"/>
<path fill="#fa456e" d="M314 162 368 164 352 173 315 171Z"/><path stroke="#ffd3d3" stroke-width="3" d="M317 165 359 167"/>
<path fill="none" stroke="#153759" opacity=".65" d="M494 151 490 174 494 215M576 155 567 184 553 217M423 179 548 173"/>
<path fill="#1d3859" d="M434 168h20v4h-20zm69 2h21v4h-21zm67-15-8-14q21-6 34 8l-3 7Z"/>
${wheel(380, 205, .71)}${wheel(619, 219, .85)}
</svg>`;
