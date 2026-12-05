package app.adsonly.keycloak;

import jakarta.ws.rs.core.MultivaluedMap;
import jakarta.ws.rs.core.Response;
import org.jboss.logging.Logger;
import org.keycloak.authentication.RequiredActionContext;
import org.keycloak.authentication.RequiredActionProvider;
import org.keycloak.models.RealmModel;
import org.keycloak.models.RoleModel;
import org.keycloak.models.UserModel;
import org.keycloak.services.validation.Validation;

/**
 * "What brings you to Adsonly?" Runs once for every account that has no side yet (new sign-ups, Google sign-ins, anyone
 * created by hand), before the app ever sees them. The answer becomes a realm role, which the person cannot edit: the
 * account console only lets people change their own profile, never their roles.
 */
public class OnboardingAction implements RequiredActionProvider {
    static final String ID = "adsonly-onboarding";
    static final String COMPANY_ATTRIBUTE = "company_name";
    private static final Logger LOG = Logger.getLogger(OnboardingAction.class);

    /** Admin, advertiser and owner are the three sides. Anyone with one of them is done. */
    static boolean hasSide(RealmModel realm, UserModel user) {
        for (String n : new String[] {"admin", Onboarding.ADVERTISER, Onboarding.OWNER}) {
            RoleModel r = realm.getRole(n);
            if (r != null && user.hasRole(r)) return true;
        }
        return false;
    }

    @Override
    public void evaluateTriggers(RequiredActionContext context) {
        if (!hasSide(context.getRealm(), context.getUser())) context.getUser().addRequiredAction(ID);
    }

    @Override
    public void requiredActionChallenge(RequiredActionContext context) {
        // Accounts made with a side already (by an admin, or a script) were still queued for this step: nothing to ask them.
        if (hasSide(context.getRealm(), context.getUser())) { context.success(); return; }
        context.challenge(context.form().createForm("adsonly-onboarding.ftl"));
    }

    @Override
    public void processAction(RequiredActionContext context) {
        UserModel user = context.getUser();
        RealmModel realm = context.getRealm();
        // The account type is final. If it was set between the page opening and this submit (a second tab), keep what is there.
        if (hasSide(realm, user)) { context.success(); return; }

        MultivaluedMap<String, String> form = context.getHttpRequest().getDecodedFormParameters();
        Onboarding.Result r = Onboarding.check(form.getFirst("side"), form.getFirst("full_name"), form.getFirst("company_name"));
        if (r.problem().isPresent()) {
            Onboarding.Problem p = r.problem().get();
            Response page = context.form()
                .setAttribute("answers", java.util.Map.of(
                    "side", orEmpty(form.getFirst("side")), "full_name", orEmpty(form.getFirst("full_name")), "company_name", orEmpty(form.getFirst("company_name"))))
                .addError(new org.keycloak.models.utils.FormMessage(p.field(), p.messageKey()))
                .createForm("adsonly-onboarding.ftl");
            context.challenge(page);
            return;
        }
        Onboarding.Answers a = r.answers().get();
        RoleModel role = realm.getRole(a.side());
        if (role == null) {
            LOG.errorf("Realm %s has no role '%s'; run keycloak/configure.py", realm.getName(), a.side());
            context.challenge(context.form().setError("onboardingChoose").createForm("adsonly-onboarding.ftl"));
            return;
        }
        user.setFirstName(a.firstName());
        user.setLastName(a.lastName());
        if (a.company().isEmpty()) user.removeAttribute(COMPANY_ATTRIBUTE); else user.setSingleAttribute(COMPANY_ATTRIBUTE, a.company());
        user.grantRole(role);
        LOG.infof("Account %s is now %s", user.getId(), a.side());
        context.success();
    }

    private static String orEmpty(String s) { return s == null ? "" : s; }

    @Override
    public void close() {}
}
