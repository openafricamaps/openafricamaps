package io.github.openafricamaps

/** The API refused a request, or answered something unreadable. */
public class OamApiException(
    /** Stable code such as `INVALID_API_KEY`; `HTTP_<status>` when the answer has none. */
    public val code: String,
    override val message: String,
    public val status: Int,
    /** Parameter at fault, when there is one. */
    public val field: String? = null,
    /** Quote it when reporting a problem to the operator of the API. */
    public val requestId: String? = null,
    /** Page describing this error code. */
    public val docs: String? = null,
    cause: Throwable? = null,
) : Exception(message, cause) {
    override fun toString(): String = "OamApiException($code, HTTP $status): $message"
}
