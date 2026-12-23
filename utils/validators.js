const ALLOWED_GENDERS = new Map([
  ['male', 'Male'],
  ['female', 'Female'],
  ['other', 'Other'],
]);

export function sanitizeString(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim();
}

export function validateApplicationInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, errors: ['Request body must be a JSON object.'] };
  }

  const errors = [];

  const name = sanitizeString(body.name);
  const phone = sanitizeString(body.phone);
  const rawGender = sanitizeString(body.gender);
  const city = sanitizeString(body.city);
  const state = sanitizeString(body.state);

  if (!name) {
    errors.push('name is required.');
  } else if (name.length < 2 || name.length > 100) {
    errors.push('name must be between 2 and 100 characters.');
  }

  if (!phone) {
    errors.push('phone is required.');
  } else {
    const digitsOnly = phone.replace(/\D/g, '');
    if (!/^[+\d\s()-]{7,20}$/.test(phone) || digitsOnly.length < 10 || digitsOnly.length > 15) {
      errors.push('phone must be a valid phone number containing 10 to 15 digits.');
    }
  }

  const normalizedGender = ALLOWED_GENDERS.get(rawGender.toLowerCase());
  if (!rawGender) {
    errors.push('gender is required.');
  } else if (!normalizedGender) {
    errors.push('gender must be one of: Male, Female, Other.');
  }

  if (!city) {
    errors.push('city is required.');
  } else if (city.length < 2 || city.length > 80) {
    errors.push('city must be between 2 and 80 characters.');
  }

  if (!state) {
    errors.push('state is required.');
  } else if (state.length < 2 || state.length > 80) {
    errors.push('state must be between 2 and 80 characters.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    data: {
      name,
      phone,
      gender: normalizedGender,
      city,
      state,
    },
  };
}

export function validateLoginInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, message: 'Request body must be a JSON object.' };
  }

  const username = sanitizeString(body.username).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password) {
    return { valid: false, message: 'username and password are required.' };
  }

  return {
    valid: true,
    data: { username, password },
  };
}

export function normalizeIdParam(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().toUpperCase();
}
