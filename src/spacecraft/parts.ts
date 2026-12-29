type Spot = [number, number, number]

/** Where a part is on the model, in the metres and axes of `loadVoyager`. */
export interface Place {
  /** The point its label belongs to. */
  at: Spot
  /** Opposite corners of the room it takes up. */
  box: [Spot, Spot]
  /** The side to look at it from. */
  from: Spot
  /** How much of the picture it fills once it is chosen. */
  fill: number
}

export const parts = [
  {
    id: 'antenna',
    name: 'Antenna',
    text: [
      'The dish is 3.7 meters across and stays pointed at Earth. Everything the spacecraft measures comes home through it, and every command arrives through it.',
      'It normally sends 160 bits a second. At that speed, a one-megabyte photo would take about 14 hours.',
    ],
    place: { at: [0, 2.35, 0], box: [[-1.95, 0.62, -1.95], [1.95, 2.4, 1.95]], from: [1, 0.75, 0.6], fill: 0.8 },
  },
  {
    id: 'cameras',
    name: 'Cameras',
    text: [
      'Two cameras, one for wide views and one for close-ups, sit on an arm that turns, so they could stay on a planet while the spacecraft flew past. They took the planet photos on this site.',
      'Voyager 2’s were switched off in late 1989, after Neptune. Voyager 1’s followed on February 14, 1990, after a last portrait of the planets. That saved power.',
    ],
    place: { at: [0.36, 0.17, -3.2], box: [[-0.45, -0.5, -4.2], [0.45, 1.25, -2.9]], from: [1, 0.2, -0.45], fill: 0.7 },
  },
  {
    id: 'power',
    name: 'Power source',
    text: [
      'Three generators in a row turn the heat of decaying plutonium-238 into electricity. This far out, sunlight is too weak for solar panels.',
      'They gave about 470 watts at launch and about 225 by 2023. As the power fades, the instruments are switched off one by one.',
    ],
    place: { at: [0.2, -0.1, 3.6], box: [[-0.45, -0.75, 2.6], [0.45, 0.35, 4.6]], from: [1, 0.35, 0.6], fill: 0.7 },
  },
  {
    id: 'boom',
    name: 'Magnetometer boom',
    text: [
      'A mast 13 meters long, folded into a canister for the launch. It holds two magnetometers, one at the tip and one partway along, far from the spacecraft’s own magnetism.',
      'They measure the magnetic field around the spacecraft, today in the space between the stars.',
    ],
    place: { at: [0, 5.1, 7.4], box: [[-0.25, 0.15, 1], [0.25, 9, 12.8]], from: [1, 0.25, -0.35], fill: 0.85 },
  },
  {
    id: 'record',
    name: 'Golden Record',
    text: [
      'A gold-plated copper disc, 30 centimeters across, with sounds and pictures of Earth for anyone who might find it: 115 images, greetings in 55 languages and 90 minutes of music.',
      'What you see is its cover. The engraving explains how to play the record and where it came from.',
    ],
    more: { href: '/golden-record/', name: 'Open the Golden Record' },
    place: { at: [0.96, 0, 0], box: [[0.88, -0.2, -0.2], [1, 0.2, 0.2]], from: [1, 0.12, 0.25], fill: 0.42 },
  },
] satisfies { id: string; name: string; text: string[]; more?: { href: string; name: string }; place: Place }[]

export type PartId = (typeof parts)[number]['id']
