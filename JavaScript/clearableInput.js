export function makeClearableInput(input, onClear) {
    const wrapper = document.createElement('div');
    wrapper.className = 'clearable-input';
    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'clear-input-btn';
    button.setAttribute('aria-label', `Clear ${input.getAttribute('aria-label') || input.placeholder || 'input'}`);
    button.title = 'Clear';
    button.textContent = '×';
    wrapper.appendChild(button);

    button.addEventListener('click', () => {
        input.value = '';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        onClear?.();
        input.focus();
    });

    return { wrapper, button };
}
