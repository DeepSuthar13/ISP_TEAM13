// An original line drawing of Mahatma Gandhi, made by us as SVG path data in the spirit of the portrait on Indian banknotes:
// a bald head, round wire spectacles, large ears, a short moustache, a warm smile and a khadi shawl over the shoulders.
// It is not a copy of the RBI portrait. The same paths are used for the SVG pieces on the website and (through Path2D)
// for the 3D banknote textures. Coordinates fit a 200 x 240 box.
export const PORTRAIT = {
  box: [200, 240],
  // [0] is the head outline (also filled with paper colour)
  lines: [
    'M62 98C60 60 78 34 102 34C126 34 142 60 140 98C139 130 124 156 101 158C78 156 63 130 62 98Z',
    'M63 90C46 80 40 114 62 120', 'M139 90C156 80 162 114 140 120',                                    // ears
    'M60 96C53 97 53 110 61 112', 'M142 96C149 97 149 110 141 112',
    'M78 60Q101 52 124 60', 'M82 69Q101 63 120 69', 'M88 77Q101 73 114 77',                            // forehead lines
    'M71 96a13 13 0 1 0 26 0a13 13 0 1 0 -26 0Z', 'M105 96a13 13 0 1 0 26 0a13 13 0 1 0 -26 0Z',    // round spectacles
    'M97 95Q101 91 105 95', 'M71 94L63 91', 'M131 94L139 91',
    'M78 97Q84 93 90 97', 'M112 97Q118 93 124 97',                                                      // eyes
    'M76 84Q84 80 91 83', 'M111 83Q118 80 126 84',                                                      // brows
    'M101 103L96 120Q100 124 106 121',                                                                  // nose
    'M86 128Q94 122 101 126Q108 122 116 128Q108 132 101 130Q94 132 86 128Z',                            // moustache
    'M84 137Q101 151 118 137', 'M93 140Q101 144 109 140',                                               // smile
    'M76 118Q78 132 85 140', 'M126 118Q124 132 117 140',                                                // cheek folds
    'M89 156L88 174', 'M113 156L114 174',                                                               // neck
    'M88 174Q60 180 36 208L32 240', 'M114 174Q142 180 166 208L170 240', 'M88 174Q101 190 114 174',     // shawl
    'M100 188L94 240', 'M60 196Q72 214 70 240',
  ],
  // fine hatching on the shawl, like engraving
  hatch: Array.from({ length: 16 }, (_, i) => `M${38 + i * 8.5} 238L${50 + i * 7} ${200 - (i % 3) * 4}`),
  shawl: 'M32 240L36 208Q60 180 88 174L114 174Q142 180 166 208L170 240Z',
}
