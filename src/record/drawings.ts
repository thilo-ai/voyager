/** The drawings on the cover. The outlines are in the pixels of the photo, 1400 by 1400, and loose enough for a finger. */
export const drawings = [
  // First, so that the smaller drawings around it lie on top.
  {
    id: 'pulsars',
    name: 'Where it came from',
    text: [
      'The Sun is where the lines meet. Fourteen of them lead to pulsars, stars that flash at a steady rate, and the marks along each line give the time between its flashes in binary.',
      'Pulsars slow down over the ages, so the map also tells when the record left. The long line to the right leads to the center of our galaxy.',
    ],
    outline: 'M650 760L625 850L570 960L640 980L1035 1015V1060L735 1140L625 1322L585 1320L400 1245L185 1070V1030L290 935L385 835L480 890z',
  },
  {
    id: 'above',
    name: 'The record, from above',
    text: [
      'The record with its needle, set down where it has to start. It plays from the outside in.',
      'The marks around the edge give the time of one turn, 3.6 seconds, in binary. They count it in a unit that is explained by the two circles at the bottom right.',
    ],
    outline: 'M168 428a197 197 0 1 0 394 0a197 197 0 1 0 -394 0z',
  },
  {
    id: 'side',
    name: 'The record, from the side',
    text: ['The same record and needle, seen edge-on. The number below them is how long one side plays: about an hour.'],
    outline: 'M190 655H565V820H190z',
  },
  {
    id: 'signal',
    name: 'The signal of a picture',
    text: [
      'The pictures are stored as a wave, like the sounds. This is how each one begins. The first three lines of the picture are numbered in binary: 1, 2 and 3.',
      'The number below is how long one line lasts: about 8 milliseconds.',
    ],
    outline: 'M650 235H1195V422H650z',
  },
  {
    id: 'lines',
    name: 'How to draw the lines',
    text: ['The signal draws the picture line by line, and every line runs from top to bottom. The zigzag shows the staggered order in which they fit together.'],
    outline: 'M805 428H1200V568H1040V538H805z',
  },
  {
    id: 'picture',
    name: 'A whole picture',
    text: ['Side by side, 512 of these lines make one complete picture.'],
    outline: 'M810 580H985V538H1040V757H810z',
  },
  {
    id: 'circle',
    name: 'The first picture',
    text: ['The first picture on the record is a circle. Whoever plays it and gets a circle, not an oval, knows that the height and the width are right.'],
    outline: 'M810 757H1040V925H810z',
  },
  {
    id: 'hydrogen',
    name: 'The key to the numbers',
    text: [
      'Hydrogen, the most common atom in the universe, in its two lowest states. Changing from one to the other has a fixed time: 0.70 billionths of a second.',
      'The 1 on the line between them says: count in this. It is the unit of time on the whole cover and in the pictures.',
    ],
    outline: 'M812 1105H1078V1285H812z',
  },
] as const

export type DrawingId = (typeof drawings)[number]['id']

/** The order to read them in: how to play it, how to see the pictures, where it came from. */
const order: DrawingId[] = ['above', 'side', 'signal', 'lines', 'picture', 'circle', 'pulsars', 'hydrogen']
export const reading = order.map((id) => drawings.find((drawing) => drawing.id === id)!)
