// Stage definitions. Each row is 13 characters wide, top row first.
//   .       empty            1-8   one-hit brick (colour)
//   T       tough (2 hits)   H     heavy (3 hits)
//   S       steel, can't be broken
//   X       explosive        ?     always drops a pickup
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Levels = factory();
})(this, function () {
  'use strict';

  // Background colours are [top, bottom, glow] as RGB 0..1.
  const THEMES = {
    lagoon: [[0.05, 0.22, 0.48], [0.20, 0.66, 0.82], [0.55, 0.90, 1.00]],
    sunset: [[0.20, 0.07, 0.34], [0.93, 0.45, 0.36], [1.00, 0.78, 0.45]],
    meadow: [[0.04, 0.26, 0.30], [0.36, 0.72, 0.45], [0.80, 1.00, 0.60]],
    night:  [[0.01, 0.02, 0.09], [0.12, 0.13, 0.36], [0.50, 0.55, 1.00]],
    ember:  [[0.12, 0.02, 0.06], [0.58, 0.18, 0.12], [1.00, 0.55, 0.20]],
    candy:  [[0.36, 0.12, 0.46], [0.90, 0.50, 0.74], [1.00, 0.82, 0.95]],
  };

  const STAGES = [
    {
      name: 'First Light', theme: 'lagoon', speed: 12.5,
      rows: [
        '.............',
        '.............',
        '.11111111111.',
        '.22222?22222.',
        '.33333333333.',
        '.444?444?444.',
        '.55555555555.',
      ],
    },
    {
      name: 'Step Pyramid', theme: 'sunset', speed: 13,
      rows: [
        '......T......',
        '.....222.....',
        '....33333....',
        '...4444444...',
        '..55?555?55..',
        '.66666666666.',
        '777777?777777',
      ],
    },
    {
      name: 'Twin Pillars', theme: 'meadow', speed: 13,
      rows: [
        '.TTT.....TTT.',
        '.1?1.....1?1.',
        '.222.....222.',
        '.333..8..333.',
        '.444.888.444.',
        '.555..8..555.',
        '.666.....666.',
        '.777.....777.',
        '.SSS.....SSS.',
      ],
    },
    {
      name: 'Checker Garden', theme: 'candy', speed: 13.5,
      rows: [
        '.............',
        '4.4.4.4.4.4.4',
        '.5.5.5.5.5.5.',
        '4.4.4?4.4.4.4',
        '.5.5.5.5.5.5.',
        'T.T.T.T.T.T.T',
        '.3.3.3?3.3.3.',
        '2.2.2.2.2.2.2',
      ],
    },
    {
      name: 'Powder Keg', theme: 'ember', speed: 14,
      rows: [
        '.............',
        '1111111111111',
        '11X111X111X11',
        '2222222222222',
        '33333?3333333',
        '3X333X333X333',
        '4444444444444',
        'SS..SSSSS..SS',
      ],
    },
    {
      name: 'Diamond Sky', theme: 'night', speed: 14,
      rows: [
        'S.....6.....S',
        '.....656.....',
        '....65456....',
        '...65?3?56...',
        '..6543X3456..',
        '...65?3?56...',
        '....65456....',
        '.....656.....',
        'S.....6.....S',
      ],
    },
    {
      name: 'Rainbow Arch', theme: 'lagoon', speed: 14.5,
      rows: [
        '...1111111...',
        '..222222222..',
        '.33?33333?33.',
        '444.......444',
        '55..TTTTT..55',
        '66..T?X?T..66',
        '77..TTTTT..77',
        '88.........88',
      ],
    },
    {
      name: 'Honeycomb', theme: 'sunset', speed: 14.5,
      rows: [
        '.33.33.33.33.',
        '3223223223223',
        '.33.33.33.33.',
        '..T..T..T..T.',
        '.22.22.22.22.',
        '2?32332?32332',
        '.22.22.22.22.',
      ],
    },
    {
      name: 'The Vault', theme: 'night', speed: 15,
      rows: [
        'SSSSSSSSSSSSS',
        'S55555555555S',
        'S5HHHHHHHHH5S',
        'S5H???X???H5S',
        'S5HHHHHHHHH5S',
        'S55555555555S',
        'S...........S',
        'SSSS..T..SSSS',
      ],
    },
    {
      name: 'Switchback', theme: 'meadow', speed: 15,
      rows: [
        '33333333333??',
        '.............',
        'SSSSSSSSSS...',
        '5555555555555',
        '.............',
        '...SSSSSSSSSS',
        '7777777777777',
        'TTTTTTTTTTTTT',
      ],
    },
    {
      name: 'Heartbeat', theme: 'candy', speed: 15.5,
      rows: [
        '.............',
        '..111...111..',
        '.1?111.111?1.',
        '1111111111111',
        '1111HHXHH1111',
        '.11111111111.',
        '..111111111..',
        '....11?11....',
        '......1......',
      ],
    },
    {
      name: 'The Core', theme: 'ember', speed: 16,
      rows: [
        'SS.SS...SS.SS',
        'HHHHHHHHHHHHH',
        'TTTTTTTTTTTTT',
        '6666X666X6666',
        '55555555555?5',
        '4444?44444444',
        'S.S.S.S.S.S.S',
        '3333333333333',
      ],
    },
  ];

  return { COLS: 13, STAGES, THEMES };
});
