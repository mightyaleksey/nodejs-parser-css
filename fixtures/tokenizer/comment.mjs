export const input = [
  '/* comment token */',
  `
  /* multiline
  comment */
  `,
  '/*****/'
]

export const output = [
  [['comment', 0, 19]],
  [
    ['whitespace', 0, 3],
    ['comment', 3, 28],
    ['whitespace', 28, 31]
  ],
  [['comment', 0, 7]]
]
