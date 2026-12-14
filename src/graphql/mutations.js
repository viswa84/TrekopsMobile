import { gql } from '@apollo/client';

export const LOGIN = gql`
  mutation Login($companyCode: String!, $username: String!, $password: String!) {
    login(companyCode: $companyCode, username: $username, password: $password) {
      token
      user {
        _id username name email phone role avatar
        companyCode companyName
        notificationPrefs { newBooking paymentReceived batchFull cancelation lowSeats marketing }
        createdAt
      }
    }
  }
`;

export const SEND_MESSAGE = gql`
  mutation SendMessage($phone: String!, $text: String!) {
    sendMessage(phone: $phone, text: $text) { status }
  }
`;

export const TOGGLE_AI = gql`
  mutation ToggleAI($phone: String!, $enabled: Boolean!) {
    toggleAI(phone: $phone, enabled: $enabled) {
      phone customerName step aiEnabled
      assignedGuideId assignedGuideName lastMessageAt
    }
  }
`;

export const MARK_NOTIFICATION_READ = gql`
  mutation MarkNotificationRead($id: ID!) {
    markNotificationRead(id: $id) { _id read }
  }
`;

export const MARK_ALL_NOTIFICATIONS_READ = gql`
  mutation MarkAllNotificationsRead { markAllNotificationsRead }
`;

export const UPDATE_PROFILE = gql`
  mutation UpdateProfile($input: UpdateProfileInput!) {
    updateProfile(input: $input) {
      _id name email phone avatar
    }
  }
`;

export const UPDATE_NOTIFICATION_PREFS = gql`
  mutation UpdateNotificationPrefs($input: UpdateNotificationPrefsInput!) {
    updateNotificationPrefs(input: $input) {
      newBooking paymentReceived batchFull cancelation lowSeats marketing
    }
  }
`;

export const UPDATE_COMPANY_PROFILE = gql`
  mutation UpdateCompanyProfile($input: UpdateCompanyProfileInput!) {
    updateCompanyProfile(input: $input) {
      _id companyName tagline logoUrl signatureUrl
      establishedYear registrationNumber gstNumber panNumber
      email phone altPhone businessWhatsappNumber website
      addressLine1 addressLine2 city state country pincode
      bankName accountNumber ifscCode branchName accountHolderName
      pdfFooterText termsAndConditions cancellationPolicy aboutUs
      themeColor primaryColor secondaryColor
    }
  }
`;

/* ── Chat: guide assignment ───────────────────────── */
export const ASSIGN_GUIDE = gql`
  mutation AssignGuide($phone: String!, $guideId: ID!) {
    assignGuide(phone: $phone, guideId: $guideId) {
      phone aiEnabled assignedGuideId assignedGuideName
    }
  }
`;
export const UNASSIGN_GUIDE = gql`
  mutation UnassignGuide($phone: String!) {
    unassignGuide(phone: $phone) {
      phone aiEnabled assignedGuideId assignedGuideName
    }
  }
`;

/* ── Customers CRUD ───────────────────────────────── */
export const CREATE_CUSTOMER = gql`
  mutation CreateCustomer($input: CreateCustomerInput!) {
    createCustomer(input: $input) { _id name email phone city }
  }
`;
export const UPDATE_CUSTOMER = gql`
  mutation UpdateCustomer($id: ID!, $input: UpdateCustomerInput!) {
    updateCustomer(id: $id, input: $input) { _id name email phone city tags }
  }
`;
export const DELETE_CUSTOMER = gql`
  mutation DeleteCustomer($id: ID!) {
    deleteCustomer(id: $id) { message customer { _id name } }
  }
`;

/* ── Referrals ────────────────────────────────────── */
export const UPDATE_REFERRAL = gql`
  mutation UpdateReferral($id: ID!, $input: UpdateReferralInput!) {
    updateReferral(id: $id, input: $input) { _id discountAmount maxUses active }
  }
`;
export const UPDATE_REFERRAL_SETTINGS = gql`
  mutation UpdateReferralSettings($input: ReferralSettingsInput!) {
    updateReferralSettings(input: $input)
  }
`;

/* ── Contact inquiries ────────────────────────────── */
export const UPDATE_CONTACT_STATUS = gql`
  mutation UpdateContactStatus($id: ID!, $status: String!) {
    updateContactStatus(id: $id, status: $status) { _id status updatedAt }
  }
`;
export const DELETE_CONTACT_INQUIRY = gql`
  mutation DeleteContactInquiry($id: ID!) { deleteContactInquiry(id: $id) }
`;

/* ── Follow-up rules ──────────────────────────────── */
export const SAVE_FOLLOW_UP_RULE = gql`
  mutation SaveFollowUpRule($id: ID, $input: FollowUpRuleInput!) {
    saveFollowUpRule(id: $id, input: $input) {
      _id name condition delayHours message enabled
    }
  }
`;
export const DELETE_FOLLOW_UP_RULE = gql`
  mutation DeleteFollowUpRule($id: ID!) { deleteFollowUpRule(id: $id) }
`;
export const SET_FOLLOW_UP_RULE_ENABLED = gql`
  mutation SetFollowUpRuleEnabled($id: ID!, $enabled: Boolean!) {
    setFollowUpRuleEnabled(id: $id, enabled: $enabled) { _id enabled }
  }
`;

/* ── Integrations ─────────────────────────────────── */
export const UPSERT_INTEGRATION = gql`
  mutation UpsertIntegration($provider: String!, $credentials: JSON, $meta: JSON, $enabled: Boolean) {
    upsertIntegration(provider: $provider, credentials: $credentials, meta: $meta, enabled: $enabled) {
      _id provider enabled meta hasCredentials maskedCredentials
    }
  }
`;
export const DELETE_INTEGRATION = gql`
  mutation DeleteIntegration($provider: String!) { deleteIntegration(provider: $provider) }
`;
export const TEST_INTEGRATION = gql`
  mutation TestIntegration($provider: String!) {
    testIntegration(provider: $provider) { success message }
  }
`;

/* ── Campaigns CRUD ───────────────────────────────── */
export const CREATE_CAMPAIGN = gql`
  mutation CreateCampaign($input: CreateCampaignInput!) {
    createCampaign(input: $input) { _id name }
  }
`;
export const UPDATE_CAMPAIGN = gql`
  mutation UpdateCampaign($id: ID!, $input: UpdateCampaignInput!) {
    updateCampaign(id: $id, input: $input) { _id name }
  }
`;
export const DELETE_CAMPAIGN = gql`
  mutation DeleteCampaign($id: ID!) {
    deleteCampaign(id: $id) { message }
  }
`;

/* ── Guides CRUD ──────────────────────────────────── */
export const CREATE_GUIDE = gql`
  mutation CreateGuide($input: GuideInput!) {
    createGuide(input: $input) { _id name phone }
  }
`;
export const UPDATE_GUIDE = gql`
  mutation UpdateGuide($id: ID!, $input: GuideInput!) {
    updateGuide(id: $id, input: $input) { _id name phone }
  }
`;
export const DELETE_GUIDE = gql`
  mutation DeleteGuide($id: ID!) {
    deleteGuide(id: $id)
  }
`;

/* ── Participants ─────────────────────────────────── */
export const CREATE_PARTICIPANT = gql`
  mutation CreateParticipant(
    $departureId: ID!, $bookingId: ID!, $name: String!, $phone: String!,
    $boardingPointId: ID, $boardingPointName: String, $bloodGroup: String, $weight: Float
  ) {
    createParticipant(
      departureId: $departureId, bookingId: $bookingId, name: $name, phone: $phone,
      boardingPointId: $boardingPointId, boardingPointName: $boardingPointName,
      bloodGroup: $bloodGroup, weight: $weight
    ) { _id name phone }
  }
`;
export const DELETE_PARTICIPANT = gql`
  mutation DeleteParticipant($id: ID!) {
    deleteParticipant(id: $id) { _id }
  }
`;
export const MARK_REFUNDED = gql`
  mutation MarkRefunded($bookingId: ID!) {
    markRefunded(bookingId: $bookingId) { bookingId status }
  }
`;

/* ── Treks CRUD ───────────────────────────────────── */
export const CREATE_TREK = gql`
  mutation CreateTrek($input: CreateTrekInput!) {
    createTrek(input: $input) { _id name }
  }
`;
export const UPDATE_TREK = gql`
  mutation UpdateTrek($id: ID!, $input: UpdateTrekInput!) {
    updateTrek(id: $id, input: $input) { _id name isActive }
  }
`;
export const DELETE_TREK = gql`
  mutation DeleteTrek($id: ID!) {
    deleteTrek(id: $id) { message }
  }
`;
export const PUBLISH_TREK = gql`
  mutation PublishTrek($id: ID!) { publishTrek(id: $id) { _id isActive } }
`;
export const UNPUBLISH_TREK = gql`
  mutation UnpublishTrek($id: ID!) { unpublishTrek(id: $id) { _id isActive } }
`;

/* ── Departures CRUD ──────────────────────────────── */
export const CREATE_DEPARTURE = gql`
  mutation CreateDeparture($input: CreateDepartureInput!) {
    createDeparture(input: $input) { _id uniqueId trekName status }
  }
`;
export const UPDATE_DEPARTURE = gql`
  mutation UpdateDeparture($id: ID!, $input: UpdateDepartureInput!) {
    updateDeparture(id: $id, input: $input) { _id uniqueId trekName status }
  }
`;
export const DELETE_DEPARTURE = gql`
  mutation DeleteDeparture($id: ID!) {
    deleteDeparture(id: $id) { message }
  }
`;
export const CANCEL_DEPARTURE = gql`
  mutation CancelDeparture($id: ID!, $reason: String!) {
    cancelDeparture(id: $id, reason: $reason) { _id status }
  }
`;

/* ── Coupons CRUD ─────────────────────────────────── */
export const CREATE_COUPON = gql`
  mutation CreateCoupon($input: CouponInput!) {
    createCoupon(input: $input) { _id code }
  }
`;
export const UPDATE_COUPON = gql`
  mutation UpdateCoupon($id: ID!, $input: CouponInput!) {
    updateCoupon(id: $id, input: $input) { _id code }
  }
`;
export const DELETE_COUPON = gql`
  mutation DeleteCoupon($id: ID!) {
    deleteCoupon(id: $id)
  }
`;
export const TOGGLE_COUPON = gql`
  mutation ToggleCoupon($id: ID!) {
    toggleCoupon(id: $id) { _id isActive }
  }
`;

/* ── Cities CRUD ──────────────────────────────────── */
export const CREATE_CITY = gql`
  mutation CreateCity($input: CreateCityInput!) {
    createCity(input: $input) { _id name state isActive }
  }
`;
export const UPDATE_CITY = gql`
  mutation UpdateCity($id: ID!, $input: UpdateCityInput!) {
    updateCity(id: $id, input: $input) { _id name state isActive }
  }
`;
export const DELETE_CITY = gql`
  mutation DeleteCity($id: ID!) {
    deleteCity(id: $id)
  }
`;

/* ── Boarding points CRUD ─────────────────────────── */
export const CREATE_BOARDING_POINT = gql`
  mutation CreateBoardingPoint($input: CreateBoardingPointInput!) {
    createBoardingPoint(input: $input) {
      _id cityId name googleMapLink latitude longitude isActive
    }
  }
`;
export const UPDATE_BOARDING_POINT = gql`
  mutation UpdateBoardingPoint($id: ID!, $input: UpdateBoardingPointInput!) {
    updateBoardingPoint(id: $id, input: $input) {
      _id cityId name googleMapLink latitude longitude isActive
    }
  }
`;
export const DELETE_BOARDING_POINT = gql`
  mutation DeleteBoardingPoint($id: ID!) {
    deleteBoardingPoint(id: $id)
  }
`;

export const APPROVE_MANUAL_PAYMENT = gql`
  mutation ApproveManualPayment($bookingId: ID!, $amountReceived: Float, $note: String) {
    approveManualPayment(bookingId: $bookingId, amountReceived: $amountReceived, note: $note) {
      success
      message
      bookingId
      bookingStatus
      paidAmount
      pendingAmount
      participantLink
    }
  }
`;

export const REJECT_MANUAL_PAYMENT = gql`
  mutation RejectManualPayment($bookingId: ID!, $reason: String!) {
    rejectManualPayment(bookingId: $bookingId, reason: $reason) {
      success
      message
      bookingId
      bookingStatus
    }
  }
`;
