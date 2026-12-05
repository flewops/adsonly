package app.adsonly.keycloak;

import org.keycloak.Config;
import org.keycloak.authentication.RequiredActionFactory;
import org.keycloak.authentication.RequiredActionProvider;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.KeycloakSessionFactory;

public class OnboardingActionFactory implements RequiredActionFactory {
    @Override public String getId() { return OnboardingAction.ID; }
    @Override public String getDisplayText() { return "Choose account type (advertiser or adspace owner)"; }
    @Override public RequiredActionProvider create(KeycloakSession session) { return new OnboardingAction(); }
    @Override public void init(Config.Scope config) {}
    @Override public void postInit(KeycloakSessionFactory factory) {}
    @Override public void close() {}
}
