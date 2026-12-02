import type { FormEvent } from 'react';

export function vietnameseValidity(event: FormEvent<HTMLFormElement>) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  const validity = input.validity;
  let message = '';
  if (validity.valueMissing) message = input.type === 'email' ? 'Vui lòng nhập email.' : input.name === 'password' ? 'Vui lòng nhập mật khẩu.' : 'Vui lòng nhập họ và tên.';
  else if (validity.typeMismatch && input.type === 'email') message = 'Email chưa đúng định dạng. Ví dụ: ban@example.com. Không dùng chữ có dấu trong email.';
  else if (validity.tooShort) message = `Vui lòng nhập ít nhất ${input.minLength} ký tự.`;
  else if (validity.tooLong) message = `Vui lòng nhập tối đa ${input.maxLength} ký tự.`;
  input.setCustomValidity(message);
}

export function clearVietnameseValidity(event: FormEvent<HTMLFormElement>) {
  if (event.target instanceof HTMLInputElement) event.target.setCustomValidity('');
}
