package app.adsonly.keycloak;

import java.util.Locale;
import java.util.Optional;

/**
 * What the "What brings you to Adsonly?" step accepts. Kept free of Keycloak types so the rules can be tested on their own.
 */
final class Onboarding {
    static final String ADVERTISER = "advertiser";
    static final String OWNER = "owner";
    static final int NAME_MAX = 120;
    static final int COMPANY_MAX = 160;

    /** The cleaned-up answers. */
    record Answers(String side, String firstName, String lastName, String company) {}

    /** Why an answer was refused: the message key and the form field it belongs to. */
    record Problem(String field, String messageKey) {}

    private Onboarding() {}

    static String squash(String s) {
        return s == null ? "" : String.join(" ", s.trim().split("\\s+")).trim();
    }

    /** Returns the cleaned answers, or the first thing wrong with them. */
    static Result check(String side, String fullName, String company) {
        String s = side == null ? "" : side.trim().toLowerCase(Locale.ROOT);
        if (!s.equals(ADVERTISER) && !s.equals(OWNER)) return Result.bad("side", "onboardingChoose");
        String name = squash(fullName);
        if (name.codePointCount(0, name.length()) < 2) return Result.bad("full_name", "onboardingNameMissing");
        if (name.codePointCount(0, name.length()) > NAME_MAX) return Result.bad("full_name", "onboardingNameLong");
        String co = squash(company);
        if (s.equals(OWNER) && co.isEmpty()) return Result.bad("company_name", "onboardingCompanyMissing");
        if (co.codePointCount(0, co.length()) > COMPANY_MAX) return Result.bad("company_name", "onboardingCompanyLong");
        int sp = name.indexOf(' ');
        String first = sp < 0 ? name : name.substring(0, sp);
        String last = sp < 0 ? "" : name.substring(sp + 1);
        return Result.ok(new Answers(s, first, last, co));
    }

    record Result(Optional<Answers> answers, Optional<Problem> problem) {
        static Result ok(Answers a) { return new Result(Optional.of(a), Optional.empty()); }
        static Result bad(String field, String key) { return new Result(Optional.empty(), Optional.of(new Problem(field, key))); }
    }
}
