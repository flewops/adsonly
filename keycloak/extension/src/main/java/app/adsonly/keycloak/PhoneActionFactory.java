package app.adsonly.keycloak;

import org.keycloak.Config;
import org.keycloak.authentication.RequiredActionFactory;
import org.keycloak.authentication.RequiredActionProvider;
import org.keycloak.models.KeycloakSession;
import org.keycloak.models.KeycloakSessionFactory;

public class PhoneActionFactory implements RequiredActionFactory {
    @Override public String getId() { return PhoneAction.ID; }
    @Override public String getDisplayText() { return "Confirm mobile number (code by text)"; }
    @Override public RequiredActionProvider create(KeycloakSession session) { return new PhoneAction(); }
    @Override public void init(Config.Scope config) {}
    @Override public void postInit(KeycloakSessionFactory factory) {}
    @Override public void close() {}
}
