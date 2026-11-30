/* global __HAS_SERVER__ */

/** False in the web version, which has no Reddit login, Redis or API. */
export const hasServer = __HAS_SERVER__;
