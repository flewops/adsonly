package app.adsonly.keycloak;

import java.util.Optional;

/** A mobile number as people type it ("98765 43210", "+91 98765 43210", "919876543210") turned into a country code and the rest. */
record Phone(String countryCode, String mobile) {

    /** "+919876543210": how the number is stored and compared. */
    String full() { return "+" + countryCode + mobile; }

    /** "+91 98765 43210": how it is shown back. */
    String shown() {
        return mobile.length() == 10 ? "+" + countryCode + " " + mobile.substring(0, 5) + " " + mobile.substring(5) : full();
    }

    static Optional<Phone> parse(String raw) {
        if (raw == null) return Optional.empty();
        String digits = raw.replaceAll("\\D", "");
        int n = digits.length();
        if (n == 10) return Optional.of(new Phone("91", digits));
        if (n == 12 && digits.startsWith("91")) return Optional.of(new Phone("91", digits.substring(2)));
        if (n >= 11 && n <= 15) return Optional.of(new Phone(digits.substring(0, n - 10), digits.substring(n - 10)));
        return Optional.empty();
    }
}
