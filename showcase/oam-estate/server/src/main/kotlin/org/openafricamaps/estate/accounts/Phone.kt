package org.openafricamaps.estate.accounts

private val INTERNATIONAL = Regex("^\\+[1-9][0-9]{7,14}$")

/** « 70 12 34 56 », « 0022370123456 » et « +223 70-12-34-56 » sont le même numéro. Null s'il n'en est pas un. */
fun phoneOf(typed: String, dialCode: String): String? {
    val compact = typed.filterNot { it.isWhitespace() || it in "-.()\u00A0\u202F" }
    val number = when {
        compact.startsWith("+") -> compact
        compact.startsWith("00") -> "+" + compact.drop(2)
        else -> "+$dialCode$compact"
    }
    return number.takeIf(INTERNATIONAL::matches)
}
