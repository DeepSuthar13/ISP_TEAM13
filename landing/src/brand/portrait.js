// An original line-art bust, drawn by us as SVG path data, in the spirit of the portrait watermark on Indian banknotes:
// a bald head, round spectacles, prominent ears, a gentle smile, and a shawl over the shoulders.
// The same paths are used for the SVG seal on the website and (through Path2D) for the 3D banknote textures.
// Coordinates fit a 200 x 240 box.
export const PORTRAIT = {
  box: [200, 240],
  // outline strokes
  lines: [
    'M58 92C58 54 78 38 100 38C122 38 142 54 142 92C142 126 124 152 100 154C76 152 58 126 58 92Z', // head
    'M58 86C47 82 44 104 58 110', 'M142 86C153 82 156 104 142 110',                                   // ears
    'M69 92a13 13 0 1 0 26 0a13 13 0 1 0 -26 0Z', 'M105 92a13 13 0 1 0 26 0a13 13 0 1 0 -26 0Z',                                         // spectacles (drawn below with a shift)
    'M95 91Q100 87 105 91', 'M69 90L58 88', 'M131 90L142 88',                                           // bridge and arms
    'M70 76Q82 70 94 75', 'M106 75Q118 70 130 76',                                                      // brows
    'M76 93Q82 89 88 93', 'M112 93Q118 89 124 93',                                                      // eyes
    'M100 98L96 118Q100 122 104 118',                                                                   // nose
    'M87 134Q100 144 113 134', 'M91 138Q100 142 109 138',                                               // smile
    'M60 70Q58 60 64 54', 'M140 70Q142 60 136 54',                                                      // wisps of hair
    'M84 152L82 174Q58 182 34 208L34 240', 'M116 152L118 174Q142 182 166 208L166 240',               // neck and shawl
    'M82 174Q100 186 118 174',
  ],
  // fine hatching on the shawl, like engraving
  hatch: Array.from({ length: 14 }, (_, i) => `M${40 + i * 9} ${236}L${52 + i * 7.5} ${196 - (i % 3) * 4}`),
}