export enum AuthenticationType {
  NONE = 'none',
  API_KEY = 'api_key',
  BASIC = 'basic',
  BEARER = 'bearer',
  LOGIN_TOKEN = 'login_token',
  LOGIN_REFRESH_TOKEN = 'login_refresh_token',
}


export interface LoginAuthenticationConfig {
  url: string;
  method: 'GET' | 'POST';

  credentials: {
    username: string;
    password: string;
  };

  requestConfig: {
    usernameField: string;
    passwordField: string;
  };

  tokenConfig: {
    accessTokenPath: string;
    expiresInPath?: string;
    tokenType?: string;
    headerName?: string;
  };
}

export interface ApiKeyAuthenticationConfig {
  key: string;
  placement: 'header' | 'query';
  name: string;
}

export interface BasicAuthenticationConfig {
  username: string;
  password: string;
}

export interface BearerAuthenticationConfig {
  token: string;
}