export const input = [
  '"string token"',
  '"string',
  '"string\\""',
  '"str\\\ning"',
  '"str\ning"'
]

export const output = [
  [['string', 0, 14]],
  [['string', 0, 7]],
  [['string', 0, 10]],
  [['string', 0, 10]],
  [
    ['bad_string', 0, 4],
    ['whitespace', 4, 5],
    ['ident', 5, 8],
    ['string', 8, 9]
  ]
]
