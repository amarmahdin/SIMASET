/**
 * Upload file dengan progress tracking menggunakan XMLHttpRequest
 * @param {string} url - URL endpoint untuk upload
 * @param {FormData} formData - FormData yang akan diupload
 * @param {Object} options - Opsi tambahan
 * @param {Function} onProgress - Callback untuk progress (percent: number)
 * @param {Object} credentials - Credentials untuk fetch (include, dll)
 * @returns {Promise<Response>} Promise yang resolve dengan Response object
 */
export const uploadWithProgress = (url, formData, options = {}) => {
  const {
    onProgress,
    credentials = 'include',
    method = 'POST',
    headers = {},
  } = options;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    // Track upload progress
    if (onProgress) {
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          const percent = Math.round((e.loaded / e.total) * 100);
          onProgress(percent);
        }
      });
    }

    // Handle completion
    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        // Create a Response-like object
        const response = {
          ok: true,
          status: xhr.status,
          statusText: xhr.statusText,
          headers: new Headers(),
          json: async () => {
            try {
              return JSON.parse(xhr.responseText);
            } catch (e) {
              throw new Error('Invalid JSON response');
            }
          },
          text: async () => xhr.responseText,
        };

        // Parse headers
        const headerLines = xhr.getAllResponseHeaders().trim().split('\r\n');
        headerLines.forEach((line) => {
          const [key, value] = line.split(': ');
          if (key && value) {
            response.headers.append(key, value);
          }
        });

        resolve(response);
      } else {
        // Create error response
        const response = {
          ok: false,
          status: xhr.status,
          statusText: xhr.statusText,
          headers: new Headers(),
          json: async () => {
            try {
              return JSON.parse(xhr.responseText);
            } catch (e) {
              return { msg: xhr.responseText || 'Unknown error' };
            }
          },
          text: async () => xhr.responseText,
        };

        resolve(response);
      }
    });

    // Handle errors
    xhr.addEventListener('error', () => {
      reject(new Error('Network error'));
    });

    xhr.addEventListener('abort', () => {
      reject(new Error('Upload aborted'));
    });

    // Open connection
    xhr.open(method, url, true);

    // Set credentials
    if (credentials === 'include') {
      xhr.withCredentials = true;
    }

    // Set custom headers (jangan set Content-Type, biarkan browser set otomatis untuk FormData)
    Object.keys(headers).forEach((key) => {
      if (key.toLowerCase() !== 'content-type') {
        xhr.setRequestHeader(key, headers[key]);
      }
    });

    // Send request
    xhr.send(formData);
  });
};

