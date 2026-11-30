export const LOW_LOGIN_LIMIT = 3;

process.env.LOGIN_RATE_LIMIT_MAX = String(LOW_LOGIN_LIMIT);
