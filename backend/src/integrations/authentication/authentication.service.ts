import { Injectable } from "@nestjs/common";
import { AuthenticationType } from "src/common/interfaces/authentication.interface";
import { ProviderIntegration } from "src/database/schemas/provider-integration.schema";

@Injectable()
export class AuthenticationService {
  async getAuthorization(
    integration: ProviderIntegration,
  ) {
    switch (integration.authentication.type) {
      case AuthenticationType.NONE:
        return {};

      case AuthenticationType.API_KEY:
        return this.getApiKeyAuth(integration);

      case AuthenticationType.BASIC:
        return this.getBasicAuth(integration);

      case AuthenticationType.BEARER:
        return this.getBearerAuth(integration);

      case AuthenticationType.LOGIN_TOKEN:
        return this.getLoginTokenAuth(integration);

      case AuthenticationType.LOGIN_REFRESH_TOKEN:
        return this.getRefreshTokenAuth(integration);

      default:
        throw new Error(
          'Unsupported authentication method',
        );
    }
  }

  private getApiKeyAuth(integration: ProviderIntegration) {
    // Read decrypted API key.
    // Return configured header or query parameter.
  }

  private getBasicAuth(integration: ProviderIntegration) {
    // Generate Basic Authorization header.
  }

  private getBearerAuth(integration: ProviderIntegration) {
    // Return static Bearer token.
  }

  private getLoginTokenAuth(integration: ProviderIntegration) {
    // Call login endpoint.
    // Extract access token.
    // Cache token with expiry.
  }

  private getRefreshTokenAuth(integration: ProviderIntegration) {
    // Get cached access token.
    // Refresh it when expired or close to expiry.
  }
}