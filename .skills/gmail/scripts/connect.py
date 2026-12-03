#!/usr/bin/env python3
"""Managed Gmail entrypoint. Input is one JSON object on stdin."""

import os
import re
import sys

from connect_contract import boolean, command, enum, fields, reject, text, text_list
from connect_transport import (
    ConnectFailure,
    execute,
    managed_credentials,
    mark_untrusted,
    read_command,
    write_result,
)


CONNECTION_ENV = "MEDO_CONNECT_GMAIL"
ROUTES = {
    "get_profile": "https://app-fzk9528wyewx-api-connect-gmail-get-profile.gateway.appmedo.com/",
    "search_messages": "https://app-fzk9528wyewx-api-connect-gmail-search-messages.gateway.appmedo.com/",
    "get_message": "https://app-fzk9528wyewx-api-connect-gmail-get-message.gateway.appmedo.com/",
    "get_thread": "https://app-fzk9528wyewx-api-connect-gmail-get-thread.gateway.appmedo.com/",
    "get_attachment": "https://app-fzk9528wyewx-api-connect-gmail-get-attachment.gateway.appmedo.com/",
    "list_labels": "https://app-fzk9528wyewx-api-connect-gmail-list-labels.gateway.appmedo.com/",
    "list_drafts": "https://app-fzk9528wyewx-api-connect-gmail-list-drafts.gateway.appmedo.com/",
    "get_draft": "https://app-fzk9528wyewx-api-connect-gmail-get-draft.gateway.appmedo.com/",
    "send_email": "https://app-fzk9528wyewx-api-connect-gmail-send-email.gateway.appmedo.com/",
    "reply_to_thread": "https://app-fzk9528wyewx-api-connect-gmail-reply-to-thread.gateway.appmedo.com/",
    "create_draft": "https://app-fzk9528wyewx-api-connect-gmail-create-draft.gateway.appmedo.com/",
    "update_draft": "https://app-fzk9528wyewx-api-connect-gmail-update-draft.gateway.appmedo.com/",
    "send_draft": "https://app-fzk9528wyewx-api-connect-gmail-send-draft.gateway.appmedo.com/",
    "delete_draft": "https://app-fzk9528wyewx-api-connect-gmail-delete-draft.gateway.appmedo.com/",
    "modify_message_labels": "https://app-fzk9528wyewx-api-connect-gmail-modify-message-labels.gateway.appmedo.com/",
    "modify_thread_labels": "https://app-fzk9528wyewx-api-connect-gmail-modify-thread-labels.gateway.appmedo.com/",
    "trash_message": "https://app-fzk9528wyewx-api-connect-gmail-trash-message.gateway.appmedo.com/",
    "untrash_message": "https://app-fzk9528wyewx-api-connect-gmail-untrash-message.gateway.appmedo.com/",
    "create_label": "https://app-fzk9528wyewx-api-connect-gmail-create-label.gateway.appmedo.com/",
    "update_label": "https://app-fzk9528wyewx-api-connect-gmail-update-label.gateway.appmedo.com/",
    "delete_label": "https://app-fzk9528wyewx-api-connect-gmail-delete-label.gateway.appmedo.com/",
}
READ_ACTIONS = (
    "get_profile", "search_messages", "get_message", "get_thread", "get_attachment",
    "list_labels", "list_drafts", "get_draft",
)
WRITE_ACTIONS = (
    "send_email", "reply_to_thread", "create_draft", "update_draft", "send_draft", "delete_draft",
    "modify_message_labels", "modify_thread_labels", "trash_message", "untrash_message",
    "create_label", "update_label", "delete_label",
)
# Deleting a draft or a label cannot be undone, so the command must carry `confirm: true`.
# The marker is checked here and removed before the request leaves this program.
CONFIRMED_ACTIONS = ("delete_draft", "delete_label")

_ID = 256
_ADDRESS = 320
_SUBJECT = 998
_BODY = 32_000
_UNSAFE_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
# Adding these is not a label change: trash has its own action and reporting spam is not offered.
_RESERVED_LABELS = ("TRASH", "SPAM")
_LABEL_VISIBILITY = ("labelShow", "labelShowIfUnread", "labelHide")
_MESSAGE_VISIBILITY = ("show", "hide")


def _email(value):
    """Reject malformed recipient addresses without attempting full RFC parsing."""
    return (
        isinstance(value, str)
        and value.count("@") == 1
        and not value.startswith("@")
        and not value.endswith("@")
        and not any(character.isspace() for character in value)
    )


def _multiline(arguments, name, required):
    """Validate an email body, which may contain line breaks and tabs."""
    if name not in arguments:
        if required:
            reject("Required arguments are missing")
        return None
    value = arguments[name]
    if not isinstance(value, str) or not value.strip() or len(value) > _BODY:
        reject(f"{name} must be non-empty text of at most {_BODY} characters")
    if _UNSAFE_CONTROL.search(value):
        reject(f"{name} contains control characters")
    return value


def _recipients(arguments, required):
    """Validate one `to` address and the optional `cc` / `bcc` lists."""
    recipient = text(arguments, "to", required=required, max_length=_ADDRESS)
    cc = text_list(arguments, "cc", maximum=50, item_max_length=_ADDRESS) or []
    bcc = text_list(arguments, "bcc", maximum=50, item_max_length=_ADDRESS) or []
    if (recipient is not None and not _email(recipient)) or any(not _email(item) for item in cc + bcc):
        reject("Recipient addresses are invalid")


def _label_changes(arguments, target):
    """Validate a nonempty, non-overlapping label change on one message or thread."""
    text(arguments, target, required=True, max_length=_ID)
    add_labels = text_list(arguments, "addLabelIds", maximum=20, item_max_length=128) or []
    remove_labels = text_list(arguments, "removeLabelIds", maximum=20, item_max_length=128) or []
    if not add_labels and not remove_labels:
        reject("At least one label change is required")
    if set(add_labels).intersection(remove_labels):
        reject("A label cannot be added and removed together")
    if set(add_labels).intersection(_RESERVED_LABELS):
        reject("Use trash_message instead of adding TRASH; reporting spam is not supported")


def _confirmed(arguments):
    """Require the explicit local confirmation marker of an irreversible action."""
    boolean(arguments, "confirm")
    if arguments.get("confirm") is not True:
        reject("Explicit confirmation is required")


def validate(action, arguments):
    """Validate the public arguments for one fixed action."""
    if action == "get_profile":
        fields(arguments, ())
    elif action == "search_messages":
        fields(arguments, ("query", "labelIds", "pageToken"))
        text(arguments, "query", max_length=2_048)
        text_list(arguments, "labelIds", maximum=50, item_max_length=128)
        text(arguments, "pageToken")
    elif action == "get_message":
        fields(arguments, ("messageId", "format"), ("messageId",))
        text(arguments, "messageId", required=True, max_length=_ID)
        enum(arguments, "format", ("metadata", "full"))
    elif action == "get_thread":
        fields(arguments, ("threadId",), ("threadId",))
        text(arguments, "threadId", required=True, max_length=_ID)
    elif action == "get_attachment":
        fields(arguments, ("messageId", "attachmentId", "fileName"), ("messageId", "attachmentId", "fileName"))
        text(arguments, "messageId", required=True, max_length=_ID)
        text(arguments, "attachmentId", required=True, max_length=2_048)
        text(arguments, "fileName", required=True, max_length=255)
    elif action == "list_labels":
        fields(arguments, ("includeDetails",))
        boolean(arguments, "includeDetails")
    elif action == "list_drafts":
        fields(arguments, ("pageToken",))
        text(arguments, "pageToken")
    elif action in ("get_draft", "send_draft"):
        fields(arguments, ("draftId",), ("draftId",))
        text(arguments, "draftId", required=True, max_length=_ID)
    elif action == "delete_draft":
        fields(arguments, ("draftId", "confirm"), ("draftId", "confirm"))
        text(arguments, "draftId", required=True, max_length=_ID)
        _confirmed(arguments)
    elif action == "send_email":
        fields(arguments, ("to", "subject", "body", "cc", "bcc", "isHtml"), ("to", "subject", "body"))
        _recipients(arguments, required=True)
        text(arguments, "subject", required=True, max_length=_SUBJECT)
        _multiline(arguments, "body", required=True)
        boolean(arguments, "isHtml")
    elif action == "reply_to_thread":
        fields(arguments, ("threadId", "to", "body", "cc", "bcc", "isHtml"), ("threadId", "to", "body"))
        text(arguments, "threadId", required=True, max_length=_ID)
        _recipients(arguments, required=True)
        _multiline(arguments, "body", required=True)
        boolean(arguments, "isHtml")
    elif action == "create_draft":
        fields(arguments, ("to", "subject", "body", "cc", "bcc", "isHtml", "threadId"), ("body",))
        _recipients(arguments, required=False)
        text(arguments, "subject", max_length=_SUBJECT)
        _multiline(arguments, "body", required=True)
        boolean(arguments, "isHtml")
        text(arguments, "threadId", max_length=_ID)
    elif action == "update_draft":
        allowed = ("draftId", "to", "subject", "body", "cc", "bcc", "isHtml", "threadId")
        fields(arguments, allowed, ("draftId",))
        text(arguments, "draftId", required=True, max_length=_ID)
        if not set(arguments).intersection(("to", "subject", "body", "cc", "bcc")):
            reject("At least one draft change is required")
        _recipients(arguments, required=False)
        text(arguments, "subject", max_length=_SUBJECT)
        _multiline(arguments, "body", required=False)
        boolean(arguments, "isHtml")
        text(arguments, "threadId", max_length=_ID)
    elif action == "modify_message_labels":
        fields(arguments, ("messageId", "addLabelIds", "removeLabelIds"), ("messageId",))
        _label_changes(arguments, "messageId")
    elif action == "modify_thread_labels":
        fields(arguments, ("threadId", "addLabelIds", "removeLabelIds"), ("threadId",))
        _label_changes(arguments, "threadId")
    elif action in ("trash_message", "untrash_message"):
        fields(arguments, ("messageId",), ("messageId",))
        text(arguments, "messageId", required=True, max_length=_ID)
    elif action == "create_label":
        fields(arguments, ("name", "labelListVisibility", "messageListVisibility"), ("name",))
        text(arguments, "name", required=True, max_length=225)
        enum(arguments, "labelListVisibility", _LABEL_VISIBILITY)
        enum(arguments, "messageListVisibility", _MESSAGE_VISIBILITY)
    elif action == "update_label":
        fields(arguments, ("labelId", "name", "labelListVisibility", "messageListVisibility"), ("labelId",))
        _user_label(arguments)
        if len(arguments) < 2:
            reject("At least one label change is required")
        text(arguments, "name", max_length=225)
        enum(arguments, "labelListVisibility", _LABEL_VISIBILITY)
        enum(arguments, "messageListVisibility", _MESSAGE_VISIBILITY)
    elif action == "delete_label":
        fields(arguments, ("labelId", "confirm"), ("labelId", "confirm"))
        _user_label(arguments)
        _confirmed(arguments)


def _user_label(arguments):
    """Only labels the mailbox owner created (IDs like `Label_12`) can be renamed or deleted."""
    label_id = text(arguments, "labelId", required=True, max_length=128)
    if not label_id.startswith("Label_"):
        reject("System labels cannot be changed")


_ITEM_RECEIPTS = ("search_messages", "list_labels", "list_drafts")
_MESSAGE_RECEIPTS = (
    "get_message", "send_email", "reply_to_thread", "send_draft", "modify_message_labels",
    "trash_message", "untrash_message",
)
_DRAFT_RECEIPTS = ("get_draft", "create_draft", "update_draft")
_LABEL_RECEIPTS = ("create_label", "update_label")


def _receipt_ok(action, data):
    """Check that a successful result carries the projected fields this action promises."""
    if action in _ITEM_RECEIPTS:
        return isinstance(data.get("items"), list)
    if action == "get_profile":
        return isinstance(data.get("emailAddress"), str)
    if action in _MESSAGE_RECEIPTS:
        return isinstance(data.get("messageId"), str)
    if action == "get_thread":
        return isinstance(data.get("threadId"), str) and isinstance(data.get("items"), list)
    if action == "modify_thread_labels":
        return data.get("success") is True and isinstance(data.get("threadId"), str)
    if action in ("delete_draft", "delete_label"):
        return data.get("success") is True
    if action in _DRAFT_RECEIPTS:
        return isinstance(data.get("draftId"), str)
    if action in _LABEL_RECEIPTS:
        return isinstance(data.get("labelId"), str)
    if action == "get_attachment":
        return isinstance(data.get("downloadUrl"), str)
    return True


def handle(value, environ=os.environ, sender=execute):
    """Validate and execute one managed Connect command."""
    action, arguments = command(value, ROUTES)
    if action in CONFIRMED_ACTIONS:
        validate(action, arguments)
    elif "confirm" in arguments:
        reject("Confirmation is not used for this action")
    else:
        validate(action, arguments)
    safe_arguments = {name: item for name, item in arguments.items() if name != "confirm"}
    gateway_jwt, connection = managed_credentials(environ, CONNECTION_ENV)
    result = sender(ROUTES[action], gateway_jwt, connection, safe_arguments)
    data = result.get("data") if isinstance(result, dict) else None
    if not (isinstance(data, dict) and result.get("successful") is True and _receipt_ok(action, data)):
        if action in WRITE_ACTIONS:
            raise ConnectFailure(
                "RESULT_UNKNOWN", "The Gmail change is unconfirmed; read the target back before any retry"
            )
        raise ConnectFailure("RESULT_UNKNOWN", "The provider returned an unexpected response")
    return mark_untrusted(result)


def main():
    """Run the stdin-to-stdout command entrypoint."""
    try:
        result = handle(read_command(sys.stdin.buffer))
        exit_code = 0
    except ConnectFailure as failure:
        result = failure.as_result()
        exit_code = 1
    except Exception:
        result = ConnectFailure("RESULT_UNKNOWN", "The provider result is unknown").as_result()
        exit_code = 1
    write_result(sys.stdout, result)
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
