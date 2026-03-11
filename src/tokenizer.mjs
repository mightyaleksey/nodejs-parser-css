/**
 * Tokenization
 * https://www.w3.org/TR/css-syntax-3/#tokenization
 */

import { assert } from './assert.mjs'

/**
 * Token types
 */
export const T_IDENT = 1
export const T_FUNCTION = 2
export const T_AT_KEYWORD = 3
export const T_HASH = 4
export const T_STRING = 5
export const T_BAD_STRING = 6
export const T_URL = 7
export const T_BAD_URL = 8
export const T_DELIM = 9
export const T_NUMBER = 10
export const T_PERCENTAGE = 11
export const T_DIMENSION = 12
export const T_WHITESPACE = 13
export const T_CDO = 14
export const T_CDC = 15
export const T_COLON = 16
export const T_SEMICOLON = 17
export const T_COMMA = 18
export const T_LEFT_BRACKET = 19
export const T_RIGHT_BRACKET = 20
export const T_LEFT_PAREN = 21
export const T_RIGHT_PAREN = 22
export const T_LEFT_BRACE = 23
export const T_RIGHT_BRACE = 24
export const T_COMMENT = 25

/**
 * Inner state
 */
let cursor
let bytes // input sequence
let byte // current byte pointer by cursor

let start

/**
 * Character codes
 *
 * \t - 009   0 - 048
 * \n - 010   9 - 057
 * \f - 012   : - 058
 * \r - 013   ; - 059
 *  " - 034   E - 069
 *  # - 035   [ - 091
 *  ' - 039   \ - 092
 *  ( - 040   ] - 093
 *  ) - 041   e - 101
 *  * - 042   { - 123
 *  + - 043   } - 125
 *  , - 044
 *  - - 045
 *  . - 046
 *  / - 047
 */

function peek (offset = 1) {
  return bytes[cursor + offset]
}

function read (bt) {
  if (bt != null) assert(byte === bt)
  return (byte = bytes[++cursor])
}

function token (type) {
  return [type, start, cursor]
}

/**
 * Byte range helpers
 */

function isDigit (bt) {
  return bt >= 48 && bt <= 57 // 0-9
}

function isHexDigit (bt) {
  if (isDigit(bt)) return true
  if (bt >= 65 && bt <= 70) return true // A-F
  if (bt >= 97 && bt <= 102) return true // a-f
  return false
}

function isIdentStart (bt) {
  // uppercase letter
  if (bt >= 65 && 90 <= bt) return true
  // low line (_)
  if (bt === 95) return true
  // lowercase letter
  if (bt >= 97 && 122 <= bt) return true
  // a non-ASCII code point (value equal to or greater than U+0080)
  if (bt >= 128) return true
  return false
}

function isIdent (bt) {
  // An ident-start code point, a digit, or U+002D HYPHEN-MINUS (-).
  return isIdentStart(bt) || isDigit(bt) || bt === 45
}

function isNewline (bt) {
  return bt === 10 || bt === 12 || bt === 13
}

function isWhitespace (bt) {
  return byte === 9 || bt === 10 || bt === 12 || bt === 13 || byte === 32
}

function isIdentSequence (bt, bt2, bt3) {
  if (bt === 45) return isValidEscape(bt2, bt3)
  if (isIdentStart(bt)) return true
  if (isValidEscape(bt, bt2)) return true
  return false
}

function isValidEscape (bt, bt2) {
  if (bt !== 92) return false
  if (isNewline(bt2)) return false
  return true
}

function consumeCommentToken () {
  // assumes /* sequence was verified earlier
  read(47) // /
  read(42) // *

  while (cursor < bytes.length) {
    if (byte === 42 && peek() === 47) {
      read(42)
      read(47)
      break
    }

    read()
  }

  // EOF inside comment → parse error,
  // but we return what we have
  return token(T_COMMENT)
}

function consumeIdentLikeToken () {
  // assumes -s or s sequence was verified earlier
  // (s - ident start)
  // mb move 45 check earlier
  if (byte === 45) read() // -
  scanIdentSequence()

  if (
    (peek(-3) === 85 || peek(-3) === 117) &&
    (peek(-2) === 82 || peek(-2) === 114) &&
    (peek(-1) === 76 || peek(-1) === 108) &&
    byte === 40
  ) {
    // todo
    read(40)
    return token(T_URL)
  }

  if (byte === 40) {
    // (
    read(40)
    return token(T_FUNCTION)
  }

  return token(T_IDENT)
}

function consumeNumericToken () {
  if (byte === 43 || byte === 45) read() // +/-

  // integer part
  while (isDigit(byte)) read()

  // decimal part
  if (byte === 46 && isDigit(peek())) {
    // .
    read()
    while (isDigit(byte)) read()
  }

  // check mantissa
  if (byte === 69 || byte === 101) {
    if (
      isDigit(peek()) ||
      ((peek() === 43 || peek() === 45) && // +/-
        isDigit(peek(2)))
    ) {
      read() // E/e
      read() // +/- or digit
      while (isDigit(byte)) read()
    }
  }

  if (isIdentSequence(byte, peek(), peek(2))) {
    scanIdentSequence()
    return token(T_DIMENSION)
  }

  if (byte === 37) {
    // %
    read(37)
    return token(T_PERCENTAGE)
  }

  return token(T_NUMBER)
}

function consumeStringToken () {
  const quote = byte // opening quote
  read()

  while (cursor < bytes.length) {
    if (byte === quote) {
      read()
      break
    }

    if (isNewline(byte)) {
      // parse error → bad string
      return token(T_BAD_STRING)
    }

    if (byte === 92) {
      // \
      if (isNewline(peek())) {
        read(92)
        read()
        continue
      }

      if (peek() != null) {
        scanEscape()
        continue
      }
    }

    read()
  }

  return token(T_STRING)
}

function scanEscape () {
  read(92) // \
  read()

  let hex = 0 // can be 1-6
  while (isHexDigit(byte) && hex < 6) {
    hex++
    read()
  }

  if (isWhitespace(byte)) read()
}

function scanIdentSequence () {
  while (cursor < bytes.length) {
    if (isIdent(byte)) {
      read()
      continue
    }

    if (byte === 92 && !isNewline(peek())) {
      scanEscape()
      continue
    }

    break
  }
}

/**
 * Public interface
 */

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export function init (input) {
  cursor = 0
  bytes = encoder.encode(input)
  byte = bytes[cursor]
}

export function nextToken () {
  // EOF
  if (byte == null) return null

  // mark the start of the current token
  start = cursor

  if (isWhitespace(byte)) {
    while (isWhitespace(byte)) read()
    return token(T_WHITESPACE)
  }

  if (byte === 47 && peek() === 42) {
    return consumeCommentToken()
  }

  switch (byte) {
    case 34: // "
    case 39: // '
      return consumeStringToken()

    case 43: // +
    case 46: // .
      if (isDigit(peek())) {
        return consumeNumericToken()
      }
      break

    case 45: // -
      if (isDigit(peek())) {
        return consumeNumericToken()
      }
      if (
        peek() === 45 && // -
        peek(2) === 62 // >
      ) {
        read(45)
        read(45)
        read(62)
        return token(T_CDC)
      }
      if (isIdentStart(peek())) {
        return consumeIdentLikeToken()
      }
      break

    case 40: // (
      read()
      return token(T_LEFT_PAREN)
    case 41: // )
      read()
      return token(T_RIGHT_PAREN)

    case 44: // ,
      read()
      return token(T_COMMA)
    case 58: // :
      read()
      return token(T_COLON)
    case 59: // ;
      read()
      return token(T_SEMICOLON)

    case 60: // <
      if (
        peek() === 33 && // !
        peek(2) === 45 && // -
        peek(3) === 45 // -
      ) {
        read(60)
        read(33)
        read(45)
        read(45)
        return token(T_CDO)
      }
      break

    case 91: // [
      read()
      return token(T_LEFT_BRACKET)
    case 93: // ]
      read()
      return token(T_RIGHT_BRACKET)

    case 123: // {
      read()
      return token(T_LEFT_BRACE)
    case 125: // }
      read()
      return token(T_RIGHT_BRACE)
  }

  if (byte === 35) {
    // #
    if (isIdent(peek()) || isValidEscape(peek(), peek(2))) {
      read(35)
      scanIdentSequence()
      return token(T_HASH)
    }
  }

  if (byte === 64 && isIdentSequence(peek(), peek(2), peek(3))) {
    // @
    read(64)
    scanIdentSequence()
    return token(T_AT_KEYWORD)
  }

  if (isDigit(byte)) {
    return consumeNumericToken()
  }

  if (isIdentStart(byte)) {
    return consumeIdentLikeToken()
  }

  read()
  return token(T_DELIM)
}

export function * generator () {
  const types = [
    '',
    'ident',
    'function',
    'at_keyword',
    'hash',
    'string',
    'bad_string',
    'url',
    'bad_url',
    'delim',
    'number',
    'percentage',
    'dimension',
    'whitespace',
    'cdo',
    'cdc',
    'colon',
    'semicolon',
    'comma',
    'left_bracket',
    'right_bracket',
    'left_paren',
    'right_paren',
    'left_brace',
    'right_brace',
    'comment'
  ]

  let token = null
  while ((token = nextToken())) yield [types[token[0]], token[1], token[2]]
}
