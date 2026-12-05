package app.adsonly.keycloak;

import jakarta.ws.rs.core.MultivaluedMap;
import org.jboss.logging.Logger;
import org.keycloak.authentication.RequiredActionContext;
import org.keycloak.authentication.RequiredActionProvider;
import org.keycloak.models.RealmModel;
import org.keycloak.models.UserModel;
import org.keycloak.models.utils.FormMessage;
import org.keycloak.sessions.AuthenticationSessionModel;

/**
 * "Confirm your mobile number": asks for a number, texts a code to it and, when the code is right, stores the number on the account
 * as {@code phone_number} with {@code phone_verified=true}. Both reach the apps as token claims, so the API never handles a code.
 * Runs once for every account without a confirmed number; admins are never asked. Switch it off with REQUIRE_PHONE_VERIFIED=false
 * (keycloak/configure.py reads that).
 */
public class PhoneAction implements RequiredActionProvider {
    static final String ID = "adsonly-phone";
    static final String NUMBER = "phone_number";
    static final String VERIFIED = "phone_verified";
    private static final String NOTE_NUMBER = "adsonly.phone.number";
    private static final String NOTE_ID = "adsonly.phone.id";
    private static final String NOTE_TRIES = "adsonly.phone.tries";
    private static final int MAX_TRIES = 5;
    private static final Logger LOG = Logger.getLogger(PhoneAction.class);
    private static final Otp OTP = Otp.fromEnvironment();

    static boolean confirmed(UserModel user) {
        String n = user.getFirstAttribute(NUMBER);
        return n != null && !n.isBlank() && "true".equals(user.getFirstAttribute(VERIFIED));
    }

    private static boolean exempt(RealmModel realm, UserModel user) {
        var admin = realm.getRole("admin");
        return admin != null && user.hasRole(admin);
    }

    @Override
    public void evaluateTriggers(RequiredActionContext context) {
        UserModel u = context.getUser();
        if (!confirmed(u) && !exempt(context.getRealm(), u)) u.addRequiredAction(ID);
    }

    @Override
    public void requiredActionChallenge(RequiredActionContext context) {
        UserModel u = context.getUser();
        if (confirmed(u) || exempt(context.getRealm(), u)) { context.success(); return; }
        AuthenticationSessionModel s = context.getAuthenticationSession();
        String pending = s.getAuthNote(NOTE_NUMBER);
        if (pending != null) context.challenge(codePage(context, pending, null)); else context.challenge(numberPage(context, "", null));
    }

    @Override
    public void processAction(RequiredActionContext context) {
        UserModel user = context.getUser();
        if (confirmed(user)) { context.success(); return; }
        MultivaluedMap<String, String> form = context.getHttpRequest().getDecodedFormParameters();
        AuthenticationSessionModel s = context.getAuthenticationSession();
        String step = form.getFirst("step");

        if ("change".equals(step)) {
            clear(s);
            context.challenge(numberPage(context, "", null));
            return;
        }

        if ("verify".equals(step)) {
            String stored = s.getAuthNote(NOTE_NUMBER), id = s.getAuthNote(NOTE_ID);
            Phone phone = stored == null ? null : Phone.parse(stored).orElse(null);
            if (phone == null || id == null) { clear(s); context.challenge(numberPage(context, "", "phoneExpired")); return; }
            int tries = parseInt(s.getAuthNote(NOTE_TRIES)) + 1;
            s.setAuthNote(NOTE_TRIES, Integer.toString(tries));
            if (tries > MAX_TRIES) { clear(s); context.challenge(numberPage(context, phone.shown(), "phoneTooManyTries")); return; }
            if (!OTP.check(phone, id, form.getFirst("code"))) { context.challenge(codePage(context, stored, "phoneWrongCode")); return; }
            // Someone may have confirmed the same number while this page was open.
            if (takenByAnother(context, phone)) { clear(s); context.challenge(numberPage(context, phone.shown(), "phoneTaken")); return; }
            user.setSingleAttribute(NUMBER, phone.full());
            user.setSingleAttribute(VERIFIED, "true");
            clear(s);
            LOG.infof("Account %s confirmed a mobile number", user.getId());
            context.success();
            return;
        }

        // step "send": a number was entered
        String typed = form.getFirst("phone");
        Phone phone = Phone.parse(typed).orElse(null);
        if (phone == null) { context.challenge(numberPage(context, typed == null ? "" : typed, "phoneInvalid")); return; }
        if (takenByAnother(context, phone)) { context.challenge(numberPage(context, typed, "phoneTaken")); return; }
        Otp.Sent sent = OTP.send(phone);
        if (!sent.ok()) { context.challenge(numberPage(context, typed, sent.problemKey())); return; }
        s.setAuthNote(NOTE_NUMBER, phone.full());
        s.setAuthNote(NOTE_ID, sent.id());
        s.setAuthNote(NOTE_TRIES, "0");
        context.challenge(codePage(context, phone.full(), null));
    }

    private static boolean takenByAnother(RequiredActionContext c, Phone phone) {
        return c.getSession().users().searchForUserByUserAttributeStream(c.getRealm(), NUMBER, phone.full())
            .anyMatch(o -> !o.getId().equals(c.getUser().getId()) && "true".equals(o.getFirstAttribute(VERIFIED)));
    }

    private static void clear(AuthenticationSessionModel s) {
        s.removeAuthNote(NOTE_NUMBER); s.removeAuthNote(NOTE_ID); s.removeAuthNote(NOTE_TRIES);
    }

    private static int parseInt(String s) { try { return s == null ? 0 : Integer.parseInt(s); } catch (NumberFormatException e) { return 0; } }

    private static jakarta.ws.rs.core.Response numberPage(RequiredActionContext c, String typed, String errorKey) {
        var f = c.form().setAttribute("step", "number").setAttribute("typed", typed);
        if (errorKey != null) f.addError(new FormMessage("phone", errorKey));
        return f.createForm("adsonly-phone.ftl");
    }

    private static jakarta.ws.rs.core.Response codePage(RequiredActionContext c, String storedNumber, String errorKey) {
        String shown = Phone.parse(storedNumber).map(Phone::shown).orElse(storedNumber);
        var f = c.form().setAttribute("step", "code").setAttribute("shownNumber", shown).setAttribute("devCode", OTP.isDevelopment() ? Otp.Development.CODE : "");
        if (errorKey != null) f.addError(new FormMessage("code", errorKey));
        return f.createForm("adsonly-phone.ftl");
    }

    @Override
    public void close() {}
}
