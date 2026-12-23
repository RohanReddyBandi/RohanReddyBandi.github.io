// The two bright colors as numbers, for code that paints them (the pond, the
// cursor trail). Keep in sync with tokens.css.

type RGB = [number, number, number]

export const AQUA: RGB = [0x8c, 0xea, 0xef]
export const ULTRAMARINE: RGB = [0x2e, 0x4a, 0xd1]

/** As 0–1 floats, for shaders */
export const toVec = ([r, g, b]: RGB): RGB => [r / 255, g / 255, b / 255]

// what the ducks eat
export const CRUST = '#b0702f'
export const BREAD = '#f0cd92'
