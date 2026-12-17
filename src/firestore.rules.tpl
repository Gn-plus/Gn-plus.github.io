rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function signedIn() {
      return request.auth != null;
    }
    function student(id) {
      return get(/databases/$(database)/documents/users/$(id)).data;
    }
    function isAdmin() {
      return signedIn()
        && get(/databases/$(database)/documents/config/admin).data.uid == request.auth.uid;
    }
    function isActive() {
      return signedIn() && student(request.auth.uid).status == 'active';
    }
    function canOpen(id) {
      let u = student(request.auth.uid);
      let l = get(/databases/$(database)/documents/lessons/$(id)).data;
      return u.status == 'active' && l.on == true
        && (l.all == true || l.groups.hasAny(u.groups));
    }
    function validRequest(d) {
      return d.keys().hasOnly(['name', 'phone', 'hint', 'email', 'status', 'groups', 'at'])
        && d.name is string && d.name.size() >= 2 && d.name.size() <= 60
        && d.phone is string && d.phone.size() >= 6 && d.phone.size() <= 20
        && d.hint is string && d.hint.size() <= 120
        && d.email == request.auth.token.email
        && d.status == 'pending'
        && d.groups is list && d.groups.size() == 0
        && d.at == request.time;
    }

    // The teacher. Claimed once, with the activation code only.
    match /config/admin {
      allow get: if isAdmin();
      allow create: if signedIn()
        && request.resource.data.keys().hasOnly(['uid', 'email', 'priv', 'at'])
        && request.resource.data.uid == request.auth.uid
        && hashing.sha256(request.resource.data.priv).toHexString().lower() == '__CODE_HASH__';
    }
    match /config/public {
      allow get: if true;
      allow write: if isAdmin();
    }
    match /config/app {
      allow read, write: if isAdmin();
    }
    // Lets the dashboard check that this version of the rules is live.
    match /rules/{version} {
      allow get: if version == '__RULES_VERSION__';
    }

    // Students ask to join, the teacher decides.
    match /users/{uid} {
      allow get: if signedIn() && request.auth.uid == uid;
      allow create: if signedIn() && request.auth.uid == uid && validRequest(request.resource.data);
      allow read, update, delete: if isAdmin();

      match /states/{lesson} {
        allow get: if signedIn() && request.auth.uid == uid;
        allow create, update: if isActive() && request.auth.uid == uid
          && request.resource.data.keys().hasOnly(['d', 'c', 'at'])
          && request.resource.data.d is string
          && request.resource.data.d.size() <= 500000;
        allow read, delete: if isAdmin();
      }
    }
    match /progress/{uid} {
      allow get: if signedIn() && request.auth.uid == uid;
      allow create, update: if isActive() && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['last', 'L', 'D', 'V'])
        && request.resource.data.last == request.time;
      allow read, delete: if isAdmin();
    }

    // Lessons. The locked parts open only for approved students in the right group.
    match /lessons/{id} {
      allow read: if isActive() && resource.data.on == true;
      allow read, write: if isAdmin();
    }
    match /keys/{id} {
      allow get: if signedIn() && canOpen(id);
      allow read, write: if isAdmin();
    }
    match /content/{part} {
      allow get: if signedIn() && canOpen(resource.data.lesson);
      allow read, write: if isAdmin();
    }
  }
}
