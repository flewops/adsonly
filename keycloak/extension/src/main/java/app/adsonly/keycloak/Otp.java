package app.adsonly.keycloak;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/** Sends a code to a mobile number and checks what the person typed. */
interface Otp {

    /** What happened when asking for a code. {@code id} is what {@link #check} needs back. */
    record Sent(boolean ok, String id, String problemKey) {
        static Sent sent(String id) { return new Sent(true, id, null); }
        static Sent failed(String key) { return new Sent(false, null, key); }
    }

    Sent send(Phone phone);

    boolean check(Phone phone, String id, String code);

    /** True when codes are not really sent (development without an SMS account): the page says which code to type. */
    boolean isDevelopment();

    static Otp fromEnvironment() {
        String token = env("MESSAGE_CENTRAL_AUTH_TOKEN");
        if (!token.isEmpty()) return new MessageCentral(env("MESSAGE_CENTRAL_CUSTOMER_ID"), token);
        // Never fake it in production: with no SMS account there, nobody can confirm a number.
        return "production".equalsIgnoreCase(env("ADSONLY_ENV")) ? new Unavailable() : new Development();
    }

    private static String env(String k) { String v = System.getenv(k); return v == null ? "" : v.trim(); }

    /** Development: the code is always 0000 and nothing is sent. */
    final class Development implements Otp {
        static final String CODE = "0000";
        @Override public Sent send(Phone phone) { return Sent.sent("dev"); }
        @Override public boolean check(Phone phone, String id, String code) { return "dev".equals(id) && CODE.equals(code == null ? "" : code.trim()); }
        @Override public boolean isDevelopment() { return true; }
    }

    /** Production with no SMS account configured. */
    final class Unavailable implements Otp {
        @Override public Sent send(Phone phone) { return Sent.failed("phoneUnavailable"); }
        @Override public boolean check(Phone phone, String id, String code) { return false; }
        @Override public boolean isDevelopment() { return false; }
    }

    /** Message Central's verification API (SMS to Indian and international numbers). */
    final class MessageCentral implements Otp {
        private static final ObjectMapper JSON = new ObjectMapper();
        private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();
        private final String customerId, authToken;

        MessageCentral(String customerId, String authToken) { this.customerId = customerId; this.authToken = authToken; }

        private static String q(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }

        private JsonNode call(HttpRequest.Builder b) throws Exception {
            HttpResponse<String> r = http.send(b.timeout(Duration.ofSeconds(10)).header("authToken", authToken).build(), HttpResponse.BodyHandlers.ofString());
            return JSON.readTree(r.body());
        }

        @Override public Sent send(Phone p) {
            try {
                URI u = URI.create("https://cpaas.messagecentral.com/verification/v3/send?countryCode=" + q(p.countryCode()) + "&customerId=" + q(customerId)
                    + "&flowType=SMS&mobileNumber=" + q(p.mobile()) + "&otpLength=4");
                JsonNode v = call(HttpRequest.newBuilder(u).POST(HttpRequest.BodyPublishers.noBody()));
                int code = v.path("responseCode").asInt();
                if (code == 102) return Sent.failed("phoneTooSoon");
                String id = v.path("data").path("verificationId").asText("");
                return code == 200 && !id.isEmpty() ? Sent.sent(id) : Sent.failed("phoneSendFailed");
            } catch (Exception e) {
                return Sent.failed("phoneSendFailed");
            }
        }

        @Override public boolean check(Phone p, String id, String code) {
            try {
                URI u = URI.create("https://cpaas.messagecentral.com/verification/v3/validateOtp?countryCode=" + q(p.countryCode()) + "&mobileNumber=" + q(p.mobile())
                    + "&verificationId=" + q(id) + "&customerId=" + q(customerId) + "&code=" + q(code == null ? "" : code.trim()));
                return "VERIFICATION_COMPLETED".equals(call(HttpRequest.newBuilder(u).GET()).path("data").path("verificationStatus").asText());
            } catch (Exception e) {
                return false;
            }
        }

        @Override public boolean isDevelopment() { return false; }
    }
}
