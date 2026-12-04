from apps.accounts.models import OrganizerStatus, Role, User
from apps.core.testing import PASSWORD, ApiTestCase, make_organizer, make_user


class RegistrationTests(ApiTestCase):
    def test_attendee_registration_hashes_password_and_assigns_attendee_role(self):
        response = self.client.post(
            "/api/auth/register/",
            {"email": "New.User@Example.test", "password": PASSWORD, "first_name": "Abebe", "role": "admin"},
        )

        self.assertEqual(response.status_code, 201, response.content)
        user = User.objects.get(email="new.user@example.test")
        self.assertEqual(user.role, Role.ATTENDEE)  # a client cannot choose its own role
        self.assertNotEqual(user.password, PASSWORD)
        self.assertTrue(user.check_password(PASSWORD))
        self.assertNotIn("password", response.json())

    def test_duplicate_email_is_rejected_case_insensitively(self):
        make_user(email="taken@example.test")

        response = self.client.post(
            "/api/auth/register/", {"email": "TAKEN@example.test", "password": PASSWORD}
        )

        self.assertError(response, 400, "validation_error")
        self.assertIn("email", response.json()["error"]["details"])

    def test_weak_password_is_rejected(self):
        response = self.client.post("/api/auth/register/", {"email": "weak@example.test", "password": "123"})

        self.assertError(response, 400, "validation_error")
        self.assertIn("non_field_errors", response.json()["error"]["details"])

    def test_organizer_registration_starts_pending_approval(self):
        response = self.client.post(
            "/api/auth/register/organizer/",
            {"email": "org@example.test", "password": PASSWORD, "organization_name": "Habesha Events"},
        )

        self.assertEqual(response.status_code, 201, response.content)
        user = User.objects.get(email="org@example.test")
        self.assertEqual(user.role, Role.ORGANIZER)
        self.assertEqual(user.organizer_profile.status, OrganizerStatus.PENDING)


class LoginLogoutTests(ApiTestCase):
    def setUp(self):
        self.user = make_user(email="login@example.test")

    def login(self, email="login@example.test", password=PASSWORD):
        return self.client.post("/api/auth/login/", {"email": email, "password": password})

    def test_login_returns_token_pair_and_user(self):
        response = self.login(email="LOGIN@example.test")

        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertIn("access", body)
        self.assertIn("refresh", body)
        self.assertEqual(body["user"]["role"], Role.ATTENDEE)

    def test_wrong_password_is_rejected(self):
        self.assertEqual(self.login(password="wrong-password").status_code, 401)

    def test_deactivated_user_cannot_log_in(self):
        self.user.is_active = False
        self.user.save()

        self.assertEqual(self.login().status_code, 401)

    def test_access_token_authenticates_requests(self):
        token = self.login().json()["access"]

        response = self.client.get("/api/auth/me/", HTTP_AUTHORIZATION=f"Bearer {token}")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["email"], "login@example.test")

    def test_logout_revokes_the_refresh_token(self):
        tokens = self.login().json()
        auth = {"HTTP_AUTHORIZATION": f"Bearer {tokens['access']}"}

        logout = self.client.post("/api/auth/logout/", {"refresh": tokens["refresh"]}, **auth)
        refresh = self.client.post("/api/auth/refresh/", {"refresh": tokens["refresh"]})

        self.assertEqual(logout.status_code, 204)
        self.assertEqual(refresh.status_code, 401)

    def test_profile_update_cannot_escalate_role(self):
        client = self.client_for(self.user)

        response = client.patch("/api/auth/me/", {"first_name": "Sara", "role": "admin"}, format="json")

        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, "Sara")
        self.assertEqual(self.user.role, Role.ATTENDEE)

    def test_change_password_requires_current_password(self):
        client = self.client_for(self.user)

        bad = client.post(
            "/api/auth/change-password/", {"current_password": "nope", "new_password": "An0ther-Pass!"}
        )
        good = client.post(
            "/api/auth/change-password/", {"current_password": PASSWORD, "new_password": "An0ther-Pass!"}
        )

        self.assertError(bad, 400, "validation_error")
        self.assertEqual(good.status_code, 200)
        self.assertEqual(set(good.json()), {"access", "refresh"})
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("An0ther-Pass!"))

    def test_password_change_signs_out_every_other_session(self):
        old = self.login().json()
        auth = {"HTTP_AUTHORIZATION": f"Bearer {old['access']}"}

        changed = self.client.post(
            "/api/auth/change-password/",
            {"current_password": PASSWORD, "new_password": "An0ther-Pass!"},
            **auth,
        )
        old_refresh = self.client.post("/api/auth/refresh/", {"refresh": old["refresh"]})
        new_refresh = self.client.post("/api/auth/refresh/", {"refresh": changed.json()["refresh"]})

        self.assertEqual(old_refresh.status_code, 401)
        self.assertEqual(new_refresh.status_code, 200)

    def test_deactivation_ends_existing_sessions(self):
        tokens = self.login().json()

        self.client_for(make_user(Role.ADMIN)).patch(
            f"/api/admin/users/{self.user.pk}/", {"is_active": False}, format="json"
        )

        me = self.client.get("/api/auth/me/", HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        refresh = self.client.post("/api/auth/refresh/", {"refresh": tokens["refresh"]})
        self.assertEqual((me.status_code, refresh.status_code), (401, 401))


class OrganizerApprovalTests(ApiTestCase):
    def setUp(self):
        self.admin = make_user(Role.ADMIN)
        self.pending = make_organizer(approved=False)
        self.event_payload = {
            "title": "Launch",
            "description": "d",
            "category": "conference",
            "venue": "Skylight Hotel",
            "start_at": "2099-01-01T10:00:00Z",
            "end_at": "2099-01-01T18:00:00Z",
        }

    def test_pending_organizer_cannot_create_events_until_approved(self):
        organizer_client = self.client_for(self.pending.user)
        before = organizer_client.post("/api/events/", self.event_payload, format="json")

        approve = self.client_for(self.admin).post(
            f"/api/admin/organizers/{self.pending.pk}/approve/", {"notes": "KYC verified"}
        )
        # Each real request loads the user afresh; mirror that instead of reusing the cached instance.
        fresh_user = User.objects.get(pk=self.pending.user_id)
        after = self.client_for(fresh_user).post("/api/events/", self.event_payload, format="json")

        self.assertEqual(before.status_code, 403)
        self.assertEqual(approve.status_code, 200)
        self.assertEqual(approve.json()["status"], OrganizerStatus.APPROVED)
        self.assertEqual(after.status_code, 201, after.content)

    def test_rejected_organizer_stays_blocked(self):
        self.client_for(self.admin).post(
            f"/api/admin/organizers/{self.pending.pk}/reject/", {"notes": "No docs"}
        )

        response = self.client_for(self.pending.user).post("/api/events/", self.event_payload, format="json")

        self.assertEqual(response.status_code, 403)
        self.pending.refresh_from_db()
        self.assertEqual(self.pending.review_notes, "No docs")

    def test_only_admins_can_review_organizers(self):
        other_organizer = make_organizer()

        response = self.client_for(other_organizer.user).post(
            f"/api/admin/organizers/{self.pending.pk}/approve/"
        )

        self.assertEqual(response.status_code, 403)

    def test_approving_twice_is_a_conflict(self):
        client = self.client_for(self.admin)
        client.post(f"/api/admin/organizers/{self.pending.pk}/approve/")

        response = client.post(f"/api/admin/organizers/{self.pending.pk}/approve/")

        self.assertError(response, 409, "organizer_already_reviewed")

    def test_admin_can_deactivate_accounts(self):
        attendee = make_user()

        response = self.client_for(self.admin).patch(
            f"/api/admin/users/{attendee.pk}/", {"is_active": False}, format="json"
        )

        self.assertEqual(response.status_code, 200)
        attendee.refresh_from_db()
        self.assertFalse(attendee.is_active)


class RolePermissionTests(ApiTestCase):
    """Each role is confined to its own part of the API, enforced by the backend."""

    def setUp(self):
        self.organizer = make_organizer()
        self.users = {
            Role.ADMIN: make_user(Role.ADMIN),
            Role.ORGANIZER: self.organizer.user,
            Role.ATTENDEE: make_user(Role.ATTENDEE),
            Role.POINT_OF_SALE: make_user(Role.POINT_OF_SALE),
            Role.SCANNER: make_user(Role.SCANNER),
        }

    def assert_allowed_only_for(self, method: str, url: str, allowed: set[str]) -> None:
        for role, user in self.users.items():
            response = getattr(self.client_for(user), method)(url, {}, format="json")
            if role in allowed:
                self.assertNotEqual(response.status_code, 403, f"{role} should reach {url}")
            else:
                self.assertEqual(response.status_code, 403, f"{role} must be denied {url}")

    def test_admin_endpoints_are_admin_only(self):
        for url in [
            "/api/admin/payouts/",
            "/api/admin/organizers/",
            "/api/admin/settings/",
            "/api/admin/users/",
        ]:
            self.assert_allowed_only_for("get", url, {Role.ADMIN})

    def test_organizer_finance_is_organizer_only(self):
        for url in ["/api/organizer/balance/", "/api/organizer/payouts/", "/api/organizer/transactions/"]:
            self.assert_allowed_only_for("get", url, {Role.ORGANIZER})

    def test_only_point_of_sale_accounts_can_sell_at_the_counter(self):
        self.assert_allowed_only_for("post", "/api/pos/sales/", {Role.POINT_OF_SALE})

    def test_only_scanners_can_validate_tickets(self):
        self.assert_allowed_only_for("post", "/api/tickets/validate/", {Role.SCANNER})

    def test_only_attendees_can_book_online(self):
        self.assert_allowed_only_for("post", "/api/bookings/", {Role.ATTENDEE})

    def test_anonymous_requests_are_rejected(self):
        for url in ["/api/bookings/", "/api/tickets/", "/api/dashboard/", "/api/organizer/balance/"]:
            self.assertEqual(self.client.get(url).status_code, 401, url)
